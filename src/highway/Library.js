import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { architecture, glazing, shell } from '../Architecture.js';
import { canvasMap } from '../world.js';
import { surface, roadMaterial, waterMaterial } from './Shaders.js';
import { random } from './Track.js';

// Every shape and finish the roadside is built from, made once and shared by
// all chunks. Nothing in here is ever rebuilt while driving.
export function library(wind) {
  const lit = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });
  // Lamps that only matter after dark are dimmed by the time of day.
  const dusk = (r, g, b, day = 0.12) => {
    const m = lit(r, g, b);
    m.userData.dusk = { full: m.color.clone(), day };
    return m;
  };
  const mats = {
    road: roadMaterial(),
    sea: waterMaterial(),
    barrier: surface(0xa09c92, { scale: 0.42, pooled: 0.9 }),
    wall: surface(0x8f8b82, { scale: 0.3, pooled: 0.35 }),
    deck: surface(0x77746c, { scale: 0.3 }),
    solid: surface(0xffffff, { scale: 0.4 }),
    steel: surface(0xffffff, { key: null, kind: 'painted', roughness: 0.55 }),
    galvanised: surface(0x9aa1a6, { key: null, kind: 'metal', roughness: 0.42, metalness: 0.92 }),
    boxes: surface(0xffffff, { key: null, kind: 'painted', roughness: 0.6 }),
    plastic: surface(0xffffff, { key: null, kind: 'plastic', roughness: 0.5 }),
    tile: surface(0xd9d6c8, { key: 'bathtile', scale: 0.5, relief: 0.6, kind: 'polish', cover: 0.62, roughness: 0.6 }),
    vault: surface(0x7c7a74, { scale: 0.32, cover: 0.34 }),
    grass: surface(0x9aa77c, { key: 'mossy', scale: 0.14, kind: 'leaf', roughness: 1 }),
    street: surface(0x8d8b88, { key: 'asphalt', scale: 0.22, kind: 'concrete' }),
    paved: surface(0x8f8c84, { key: 'slab', scale: 0.16, kind: 'concrete' }),
    lamp: dusk(9, 6.4, 3.6),
    white: dusk(5, 5.4, 6),
    strip: lit(5.2, 4.8, 4.1),
    red: dusk(5, 0.12, 0.06, 0.4),
    green: lit(0.12, 2.2, 0.75),
    amber: lit(5, 1.9, 0.1),
    blue: dusk(0.2, 0.7, 5),
    dots: dusk(3.4, 2.3, 1.2),
    leaves: wind.material,
    bark: surface(0x544338, { key: 'bark', scale: 1.2, kind: 'wood' }),
  };
  // Painted signs: one sheet of eight, so every panel shares a material.
  const names = [['Harbor Tunnel', 'Exit 12 · 1 mile', '↑'], ['Westport', 'Downtown', '↗'], ['Mariner Airport', 'Terminals 1–4', '↑'], ['Shoreline Expy', 'Industrial Pkwy', '↑'], ['Hollow Park', 'Exit 27', '↗'], ['Bay Bridge', 'Toll suspended', '↑'], ['Kestrel Heights', 'Exit 31 · ½ mile', '↗'], ['Uptown Loop', 'All lanes', '↑']];
  const sheet = canvasMap(2048, 1024, (c) => {
    names.forEach(([a, b, arrow], i) => {
      const x = (i % 2) * 1024, y = Math.floor(i / 2) * 256;
      c.fillStyle = '#0a5a44';
      c.fillRect(x, y, 1024, 256);
      c.strokeStyle = '#e8f4ec';
      c.lineWidth = 7;
      c.beginPath();
      c.roundRect(x + 12, y + 12, 1000, 232, 26);
      c.stroke();
      c.fillStyle = '#f4faf6';
      c.textAlign = 'left';
      c.font = '600 96px "Helvetica Neue", Arial';
      c.fillText(a, x + 52, y + 118, 780);
      c.font = '500 60px "Helvetica Neue", Arial';
      c.fillText(b, x + 52, y + 204, 780);
      c.textAlign = 'center';
      c.font = '600 150px Arial';
      c.fillText(arrow, x + 912, y + 178);
    });
  });
  sheet.wrapS = sheet.wrapT = T.ClampToEdgeWrapping;
  mats.sign = new T.MeshStandardMaterial({ map: sheet, emissiveMap: sheet, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.5 });
  mats.sign.userData.surface = null;
  // Signs of the on-ramp, and the board over the workshop door.
  const local = canvasMap(1024, 1024, (c) => {
    c.textBaseline = 'middle';
    c.fillStyle = '#0a5a44';
    c.fillRect(0, 0, 1024, 512);
    c.strokeStyle = '#e8f4ec';
    c.lineWidth = 9;
    c.beginPath();
    c.roundRect(16, 16, 992, 480, 34);
    c.stroke();
    c.fillStyle = '#f4faf6';
    c.font = '600 150px "Helvetica Neue", Arial';
    c.fillText('Highway', 64, 160, 700);
    c.font = '500 92px "Helvetica Neue", Arial';
    c.fillText('On-ramp · All districts', 64, 350, 900);
    c.font = '600 210px Arial';
    c.textAlign = 'center';
    c.fillText('↖', 880, 160);
    c.fillStyle = '#0d0f12';
    c.fillRect(0, 512, 1024, 256);
    c.fillStyle = '#f3f0ea';
    c.font = '300 130px "Helvetica Neue", Arial';
    c.fillText('W O R K S H O P', 512, 645, 960);
    c.fillStyle = '#d8a514';
    c.fillRect(0, 768, 1024, 256);
    c.fillStyle = '#121212';
    c.font = '700 150px "Helvetica Neue", Arial';
    c.fillText('MERGE LEFT', 512, 900, 940);
  });
  mats.local = new T.MeshStandardMaterial({ map: local, emissiveMap: local, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.5 });
  mats.local.userData.surface = null;
  const ads = canvasMap(2048, 1024, (c) => {
    const art = [['#101318', '#f1ede4', 'RUULA', 'Records'], ['#e9e2d3', '#22201c', 'Mariner Hotel', 'Ten floors over the harbor'], ['#1b2b4a', '#f0f3fa', 'Harbor Auto Sales', 'No two alike'], ['#7c1f1a', '#fbeee2', 'Kestrel GT', '189 mph']];
    art.forEach(([back, ink, a, b], i) => {
      const x = (i % 2) * 1024, y = Math.floor(i / 2) * 512;
      const g = c.createLinearGradient(x, y, x + 1024, y + 512);
      g.addColorStop(0, back);
      g.addColorStop(1, '#00000088');
      c.fillStyle = back;
      c.fillRect(x, y, 1024, 512);
      c.fillStyle = g;
      c.fillRect(x, y, 1024, 512);
      c.fillStyle = ink;
      c.textAlign = 'left';
      c.font = '200 132px "Helvetica Neue", Arial';
      c.fillText(a, x + 64, y + 270, 900);
      c.font = '300 52px "Helvetica Neue", Arial';
      c.fillText(b, x + 70, y + 360, 900);
    });
  });
  mats.ad = new T.MeshStandardMaterial({ map: ads, emissiveMap: ads, emissive: 0xffffff, emissiveIntensity: 0.7, roughness: 0.6 });
  mats.ad.userData.surface = null;

  const tidy = (g) => {
    g = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    return g;
  };
  const merge = (...list) => mergeGeometries(list.map(tidy));
  const box = (x, y, z, w, h, d) => new T.BoxGeometry(w, h, d).translate(x, y, z);
  const rod = (a, b, r, r2 = r, n = 10) => {
    const from = new T.Vector3(...a), to = new T.Vector3(...b), dir = to.clone().sub(from);
    return new T.CylinderGeometry(r2, r, dir.length(), n).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  };
  const arm = (side) => new T.TubeGeometry(new T.CatmullRomCurve3([[0, 9.6, 0], [side * 0.25, 10.5, 0], [side * 1.1, 11, 0], [side * 2.7, 11.15, 0]].map((p) => new T.Vector3(...p))), 16, 0.055, 8);
  // A quad with its slice of a sheet.
  const slice = (i, cols, rows, w, h) => {
    const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv, cx = i % cols, cy = Math.floor(i / cols);
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k)) / cols, 1 - (cy + 1 - uv.getY(k)) / rows);
    return g;
  };
  // Containers get their ribs from geometry, so light rakes across them.
  const container = (() => {
    const parts = [box(0, 1.3, 0, 2.38, 2.5, 12.1), box(0, 0.07, 0, 2.44, 0.14, 12.2), box(0, 2.53, 0, 2.44, 0.12, 12.2)];
    for (const x of [-1, 1]) {
      for (let i = 0; i < 34; i++) parts.push(box(x * 1.2, 1.3, -5.8 + i * 0.352, 0.05, 2.34, 0.17));
      for (const z of [-1, 1]) parts.push(box(x * 1.17, 1.3, z * 6.04, 0.12, 2.6, 0.12));
    }
    for (let i = 0; i < 4; i++) parts.push(rod([-0.85 + i * 0.57, 0.2, 6.13], [-0.85 + i * 0.57, 2.4, 6.13], 0.025, 0.025, 6));
    return merge(...parts);
  })();
  const barrel = merge(new T.LatheGeometry([[0, 0], [0.33, 0], [0.33, 0.09], [0.27, 0.1], [0.25, 0.4], [0.23, 0.42], [0.22, 0.75], [0.2, 0.78], [0.19, 0.98], [0.12, 1.02], [0, 1.02]].map((p) => new T.Vector2(...p)), 18));
  const cone = merge(box(0, 0.02, 0, 0.36, 0.04, 0.36), new T.CylinderGeometry(0.03, 0.14, 0.66, 14).translate(0, 0.36, 0));
  const jet = (() => {
    const body = new T.LatheGeometry([[0.02, -19], [0.9, -17.6], [1.7, -15], [2, -11], [2, 8], [1.5, 13], [0.6, 18.5], [0.1, 19.4]].map((p) => new T.Vector2(...p)), 20).rotateX(Math.PI / 2).translate(0, 3.6, 0);
    const wing = (side) => {
      const s = new T.Shape();
      s.moveTo(0, -4.5);
      s.lineTo(side * 17, 5.4);
      s.lineTo(side * 17, 7.2);
      s.lineTo(side * 4, 4.4);
      s.lineTo(0, 4.4);
      return new T.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 3.1, 0);
    };
    const fin = new T.Shape();
    fin.moveTo(11.5, 0);
    fin.lineTo(17, 7);
    fin.lineTo(19, 7);
    fin.lineTo(18, 0);
    const parts = [body, wing(-1), wing(1), new T.ExtrudeGeometry(fin, { depth: 0.3, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.15, 5, 0)];
    for (const x of [-1, 1]) {
      parts.push(new T.CylinderGeometry(1.05, 0.85, 4, 18).rotateX(-Math.PI / 2).translate(x * 6, 2, -0.6), box(x * 3.4, 6, 17, 6.4, 0.2, 2.2), rod([x * 2.6, 0, 1.5], [x * 2.6, 3, 1.5], 0.14));
    }
    parts.push(rod([0, 0, -14], [0, 2.6, -14], 0.12));
    return merge(...parts);
  })();
  const geos = {
    cube: new T.BoxGeometry(),
    shape: shell(),
    drum: new T.CylinderGeometry(0.5, 0.5, 1, 24),
    pole: new T.CylinderGeometry(0.5, 0.5, 1, 10),
    ball: new T.SphereGeometry(0.5, 12, 8),
    post: merge(new T.CylinderGeometry(0.085, 0.14, 9.9, 12).translate(0, 4.95, 0), box(0, 0.12, 0, 0.44, 0.24, 0.44), arm(-1), arm(1), ...[-1, 1].map((x) => box(x * 3.1, 11.16, 0, 0.95, 0.13, 0.34))),
    heads: merge(...[-1, 1].map((x) => box(x * 3.1, 11.08, 0, 0.78, 0.05, 0.26))),
    barrel, cone, container, jet,
    fan: merge(new T.CylinderGeometry(0.62, 0.62, 3.4, 20, 1, true).rotateX(Math.PI / 2), new T.CylinderGeometry(0.5, 0.5, 2.6, 16).rotateX(Math.PI / 2), box(-0.4, 0.75, 0, 0.08, 0.5, 0.1), box(0.4, 0.75, 0, 0.08, 0.5, 0.1)),
    twig: wind.twig,
    ...Object.fromEntries(names.map((_, i) => ['sign' + i, slice(i, 2, 4, 7.6, 1.9)])),
    toRamp: (() => {
      const g = new T.PlaneGeometry(6.4, 3.2), uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setY(k, 0.5 + uv.getY(k) / 2);
      return g;
    })(),
    workshop: slice(2, 1, 4, 7.2, 1.8),
    mergeLeft: slice(3, 1, 4, 3.6, 0.9),
    ...Object.fromEntries([0, 1, 2, 3].map((i) => ['ad' + i, slice(i, 2, 2, 14, 7)])),
  };
  // Houses with pitched roofs for the suburbs.
  const gable = new T.Shape();
  gable.moveTo(-0.5, 0);
  gable.lineTo(0.5, 0);
  gable.lineTo(0, 0.5);
  geos.gable = new T.ExtrudeGeometry(gable, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);

  // The city's own architecture, drawn into lists instead of a scene. Each
  // building is one glass batch and one solid batch, whatever its style.
  function buildings(seed, sizes, near) {
    return sizes.map(([w, d, h], i) => {
      const rand = random(seed + i * 977), glass = [], solid = [], trim = [], o = new T.Object3D();
      const captured = [], fake = { add: (m) => captured.push(m) };
      const maps = { finish: (color) => new T.MeshStandardMaterial({ color }), stone: { map: null } };
      const { tower, finish: close } = architecture(
        fake,
        (mat, x, y, z, a, b, c, angle = 0, geo) => {
          o.position.set(x, y, z);
          o.scale.set(a, b, c);
          o.rotation.set(0, angle, 0);
          o.updateMatrix();
          (mat.metalness === 0.42 ? glass : solid).push({ m: o.matrix.clone(), c: mat.color.clone(), cube: !geo });
        },
        () => {}, [], maps, rand,
      );
      tower(0, 0, w, d, h, near);
      close();
      const m = new T.Matrix4(), c = new T.Color();
      for (const mesh of captured) {
        for (let k = 0; k < mesh.count; k++) {
          mesh.getMatrixAt(k, m);
          mesh.getColorAt(k, c);
          trim.push({ m: m.clone(), c: c.clone() });
        }
        mesh.geometry.dispose();
        mesh.dispose();
      }
      return { w, d, h, glass, solid, trim };
    });
  }
  const grime = canvasMap(256, 256, (c) => {
    const r = random(5);
    c.fillStyle = '#777';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.12})`;
      c.beginPath();
      c.arc(r() * 256, r() * 256, 2 + r() * 26, 0, 7);
      c.fill();
    }
  });
  mats.glass = glazing(0xffffff, grime, 0.34);
  const near = buildings(11, [[26, 30, 46], [22, 26, 30], [30, 24, 62], [24, 34, 38], [28, 28, 88], [20, 30, 24], [32, 32, 54], [24, 24, 72]], true),
    low = buildings(71, [[24, 30, 12], [30, 22, 9], [20, 26, 16], [36, 24, 11]], true),
    far = buildings(131, [[34, 34, 130], [30, 40, 90], [44, 34, 160], [28, 30, 74], [36, 36, 205], [40, 30, 112], [30, 30, 64], [34, 44, 148]], false);
  // A roadside tree: limbs, then sprays of leaves.
  const rand = random(404), up = new T.Vector3(0, 1, 0), o = new T.Object3D();
  const trees = [0, 1, 2].map(() => {
    const limbs = [], leaves = [], limb = (a, b, r) => {
      const v = b.clone().sub(a);
      o.position.lerpVectors(a, b, 0.5);
      o.scale.set(r * 2, v.length() * 1.06, r * 2);
      o.quaternion.setFromUnitVectors(up, v.normalize());
      o.updateMatrix();
      limbs.push(o.matrix.clone());
    };
    const root = new T.Vector3(), fork = new T.Vector3(rand() * 0.5 - 0.25, 2.4 + rand() * 1.2, rand() * 0.5 - 0.25), tall = 3.4 + rand() * 2.6;
    limb(root, fork, 0.19);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + rand(), reach = (3 - i * 0.26) * (0.7 + rand() * 0.5), end = fork.clone().add(new T.Vector3(Math.cos(a) * reach, (0.2 + i * 0.12) * tall, Math.sin(a) * reach));
      limb(fork, end, 0.06);
      for (let k = 0; k < 7; k++) {
        o.position.lerpVectors(fork, end, 0.55 + rand() * 0.6).add(new T.Vector3(rand() - 0.5, rand() * 0.9, rand() - 0.5).multiplyScalar(1.5));
        o.rotation.set(rand() * 1.8 - 0.9, rand() * 6.3, rand() * 2.8 - 1.4);
        o.scale.setScalar(1.7 + rand() * 1.3);
        o.updateMatrix();
        leaves.push(o.matrix.clone());
      }
    }
    return { limbs, leaves };
  });
  return {
    mats, geos, near, low, far, trees, signs: names.length,
    daylight(k) {
      for (const m of Object.values(mats)) if (m.userData.dusk) m.color.copy(m.userData.dusk.full).multiplyScalar(T.MathUtils.lerp(1, m.userData.dusk.day, k));
    },
    dispose() {
      for (const g of Object.values(geos)) if (g !== wind.twig) g.dispose();
      for (const m of new Set(Object.values(mats))) if (m !== wind.material) m.dispose();
      for (const t of [sheet, local, ads, grime]) t.dispose();
    },
  };
}
