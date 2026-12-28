import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasMap } from '../world.js';
import { bathTile, carpet, damask, linen, marble, pegboard, planks, plaster, runner, facingBrick, tiled, tufted, veneer } from '../Textures.js';

// Joinery, upholstery and plumbing for the interiors. Pieces are modelled in
// metres, textured by position, and merged by material.
const PI = Math.PI;
let shared;
export function fabrics() {
  if (shared) return shared;
  const cloth = (set, scale, options = {}) => {
    const m = new T.MeshStandardMaterial({ ...tiled(set, 1, 1), ...options });
    m.userData.scale = scale;
    return m;
  };
  const plain = (color, roughness, metalness = 0, options = {}) => new T.MeshStandardMaterial({ color, roughness, metalness, ...options });
  const glow = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });
  shared = {
    damask: cloth(damask(), 1.5), runner: cloth(runner(), 2), carpet: cloth(carpet(), 1.2), marble: cloth(marble(), 3.2, { envMapIntensity: 2.2 }),
    tile: cloth(bathTile(), 1.3, { envMapIntensity: 1.6 }), walnut: cloth(veneer(), 1.1, { envMapIntensity: 1.4 }), planks: cloth(planks(), 1.7), plaster: cloth(plaster(), 2.4),
    ceiling: cloth(plaster(), 2.4, { color: 0xe2dccd }), linen: cloth(linen(), 0.7), sheet: cloth(linen(), 0.45, { color: 0xe9e6df }), velvet: cloth(linen(), 0.4, { color: 0x4c2028 }), teal: cloth(linen(), 0.4, { color: 0x27424a }),
    hide: cloth(tufted(), 0.62), peg: cloth(pegboard(), 1.2), brick: cloth(facingBrick(), 2.2),
    white: plain(0xe4e2da, 0.42), ceramic: plain(0xeceae4, 0.09, 0, { envMapIntensity: 2 }), brass: plain(0xb08a4a, 0.28, 1, { envMap: roomEcho(), envMapIntensity: 1.6 }), chrome: plain(0xc8ccd0, 0.14, 1, { envMap: roomEcho(), envMapIntensity: 1.7 }),
    iron: plain(0x24262a, 0.5, 0.7), olive: plain(0x4a5232, 0.62, 0.25), black: plain(0x121316, 0.35), screen: plain(0x07090c, 0.08, 0.2, { envMapIntensity: 2 }), leaf: plain(0x2d4a26, 0.62, 0, { side: T.DoubleSide }), paper: plain(0xcfc6b2, 0.9), red: plain(0x7c1f1c, 0.45), concrete: cloth(plaster(), 1.6, { color: 0x8d8a84 }),
    glass: new T.MeshPhysicalMaterial({ color: 0xbfd0d2, roughness: 0.05, transparent: true, opacity: 0.16, envMapIntensity: 3, depthWrite: false }),
    mirror: plain(0xc9cdd0, 0.05, 1, { envMap: roomEcho(), envMapIntensity: 1.1 }),
    shade: glow(2.1, 1.35, 0.68), bulb: glow(3.4, 2.4, 1.35), exit: glow(1.9, 0.22, 0.12), night: null,
  };
  // What each is made of, for the close-up grain.
  const made = { plaster: 'plaster', ceiling: 'plaster', damask: 'cloth', runner: 'cloth', carpet: 'cloth', linen: 'cloth', sheet: 'cloth', velvet: 'cloth', teal: 'cloth', marble: 'glass', tile: 'glass', ceramic: 'glass', walnut: 'wood', planks: 'wood', peg: 'wood', hide: 'skin', leaf: 'leaf', paper: 'plaster', brick: 'concrete', white: 'painted', black: 'plastic', red: 'cloth', olive: 'painted' };
  for (const [k, kind] of Object.entries(made)) if (shared[k]) shared[k].userData.surface = kind;
  return shared;
}
// A box whose edges and corners are rounded: each face grid is pulled onto a
// sphere of radius r around the inset core.
export function roundedBox(w, h, d, seg, r) {
  const n = seg * 2 + 1, g = new T.BoxGeometry(1, 1, 1, n, n, n), { position, normal } = g.attributes, core = [w / 2 - r, h / 2 - r, d / 2 - r], v = new T.Vector3(), q = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).multiplyScalar(2);
    // Gather the grid lines into the rounded border.
    for (let k = 0; k < 3; k++) {
      const c = v.getComponent(k), s = Math.sign(c), step = Math.round(((1 - Math.abs(c)) * n) / 2);
      v.setComponent(k, step > seg ? 0 : s);
      q.setComponent(k, step > seg ? 0 : s * Math.tan((PI / 4) * (1 - step / seg)));
    }
    q.normalize();
    position.setXYZ(i, v.x * core[0] + q.x * r, v.y * core[1] + q.y * r, v.z * core[2] + q.z * r);
    normal.setXYZ(i, q.x, q.y, q.z);
  }
  return g;
}
const cache = new Map();
export const once = (key, make) => (cache.has(key) || cache.set(key, make()), cache.get(key));
// Merge many placed pieces into one mesh per material.
export function batch(resolution = 3) {
  const lists = new Map(), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), at = new T.Vector3(), one = new T.Vector3();
  const add = (mat, geometry, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const g = (geometry.index ? geometry.toNonIndexed() : geometry.clone());
    g.applyMatrix4(m.compose(at.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), one.set(sx, sy, sz)));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    (lists.get(mat) ?? lists.set(mat, []).get(mat)).push(g);
  };
  return {
    add,
    // Everything with an edge you could touch gets a small radius.
    box(mat, x, y, z, w, h, d, r = 0.008, ry = 0, rx = 0, rz = 0) {
      const s = Math.min(w, h, d);
      add(mat, r && s > 0.004 ? roundedBox(w, h, d, s > 0.3 ? resolution + 1 : resolution - 1, Math.min(r, s * 0.49)) : new T.BoxGeometry(w, h, d), x, y, z, ry, rx, rz);
    },
    rod(mat, x, y, z, r, len, axis = 'y', seg = 24) {
      add(mat, once(['rod', r, len, seg], () => new T.CylinderGeometry(r, r, len, seg)), x, y, z, 0, axis === 'z' ? PI / 2 : 0, axis === 'x' ? PI / 2 : 0);
    },
    // Turned pieces: a profile of [radius, height] pairs.
    turn(mat, profile, x, y, z, seg = 40, sx = 1, sz = 1) {
      add(mat, new T.LatheGeometry(profile.map(([r, h]) => new T.Vector2(r, h)), seg), x, y, z, 0, 0, 0, sx, 1, sz);
    },
    ball: (mat, x, y, z, w, h, d, ry = 0) => add(mat, once('ball', () => new T.SphereGeometry(1, 36, 24)), x, y, z, ry, 0, 0, w, h, d),
    pipe(mat, points, r, seg = 10, steps = 40) {
      add(mat, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), steps, r, seg));
    },
    // Moulding: a cross-section [out, up] run between two floor points.
    run(mat, profile, x0, z0, x1, z1, y, side = 1) {
      const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), shape = new T.Shape(profile.map(([o, h]) => new T.Vector2(o, h)));
      const g = new T.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
      const along = new T.Vector3(dx / len, 0, dz / len), up = new T.Vector3(0, 1, 0), out = new T.Vector3().crossVectors(up, along).multiplyScalar(side);
      g.applyMatrix4(new T.Matrix4().makeBasis(out, up, along).setPosition(x0, y, z0));
      if (side < 0) turnFaces(g);
      add(mat, g);
    },
    end({ flip = 0, layer = 1, cast = false } = {}) {
      const group = new T.Group(), table = fabrics();
      for (const [mat, list] of lists) {
        const g = mergeGeometries(list), material = typeof mat === 'string' ? table[mat] : mat;
        if (flip) {
          const { position, normal } = g.attributes;
          for (let i = 0; i < position.count; i++) {
            position.setX(i, flip - position.getX(i));
            normal.setX(i, -normal.getX(i));
          }
          turnFaces(g);
        }
        if (material.userData.scale) project(g, material.userData.scale);
        const mesh = new T.Mesh(g, material);
        mesh.layers.set(layer);
        mesh.castShadow = cast;
        group.add(mesh);
      }
      return group;
    },
  };
}
function turnFaces(g) {
  for (const a of Object.values(g.attributes)) {
    const n = a.itemSize, d = a.array;
    for (let i = 0; i < d.length; i += n * 3) for (let k = 0; k < n; k++) [d[i + n + k], d[i + 2 * n + k]] = [d[i + 2 * n + k], d[i + n + k]];
  }
}
function project(g, scale) {
  const { position: p, normal: n, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i));
    if (y > x && y > z) uv.setXY(i, p.getX(i) / scale, p.getZ(i) / scale);
    else if (x > z) uv.setXY(i, p.getZ(i) / scale, p.getY(i) / scale);
    else uv.setXY(i, p.getX(i) / scale, p.getY(i) / scale);
  }
}
// --- Reusable furniture ----------------------------------------------------------------
export const crown = [[0, 0], [0, -0.13], [0.018, -0.13], [0.026, -0.1], [0.05, -0.085], [0.085, -0.045], [0.1, -0.02], [0.11, -0.018], [0.11, 0]];
export const base = [[0, 0], [0.022, 0], [0.022, 0.09], [0.014, 0.105], [0.014, 0.125], [0, 0.135]];
export const rail = [[0, -0.03], [0.012, -0.03], [0.03, -0.01], [0.034, 0.008], [0.024, 0.024], [0, 0.03]];
export function lamp(k, x, y, z, h = 0.5) {
  k.turn('brass', [[0, 0], [0.085, 0], [0.088, 0.012], [0.05, 0.026], [0.018, 0.04], [0.024, 0.07], [0.05, h * 0.27], [0.056, h * 0.34], [0.03, h * 0.46], [0.012, h * 0.52], [0.012, h * 0.7], [0, h * 0.7]], x, y, z);
  k.turn('shade', [[0.155, h * 0.56], [0.1, h], [0.098, h], [0.152, h * 0.56]], x, y, z, 48);
  k.rod('brass', x, y + h * 1.02, z, 0.007, 0.05);
}
export function armchair(k, x, z, ry, mat = 'velvet', wide = 0.78) {
  const c = Math.cos(ry), s = Math.sin(ry), put = (m, u, y, v, w, h, d, r, rx = 0) => k.box(m, x + u * c + v * s, y, z - u * s + v * c, w, h, d, r, ry, rx);
  put(mat, 0, 0.3, 0, wide - 0.1, 0.2, 0.72, 0.05);
  const seats = Math.max(1, Math.round((wide - 0.2) / 0.62)), each = (wide - 0.26) / seats;
  for (let i = 0; i < seats; i++) {
    put(mat, (i - (seats - 1) / 2) * each, 0.45, 0.04, each - 0.012, 0.15, 0.6, 0.06);
    put(mat, (i - (seats - 1) / 2) * each, 0.7, -0.24, each - 0.012, 0.46, 0.17, 0.075, -0.17);
  }
  put(mat, 0, 0.6, -0.34, wide - 0.06, 0.66, 0.12, 0.055, -0.13);
  for (const e of [-1, 1]) {
    put(mat, e * (wide / 2 - 0.065), 0.42, 0.02, 0.13, 0.44, 0.74, 0.05);
    put(mat, e * (wide / 2 - 0.06), 0.65, 0.03, 0.16, 0.12, 0.76, 0.058);
    for (const f of [-1, 1]) put('walnut', e * (wide / 2 - 0.09), 0.1, f * 0.29, 0.045, 0.2, 0.045, 0.012);
  }
}
export function plant(k, x, y, z, h = 1.5, seed = 1) {
  k.turn('ceramic', [[0, 0], [0.13, 0], [0.16, 0.04], [0.21, 0.3], [0.225, 0.36], [0.2, 0.37], [0.19, 0.33], [0, 0.32]], x, y, z);
  const leaf = once('leaf', () => {
    const g = new T.PlaneGeometry(0.2, 0.95, 6, 14), { position } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      const v = position.getY(i) / 0.95 + 0.5, u = position.getX(i) / 0.2;
      position.setXYZ(i, u * 0.2 * Math.sin(PI * Math.min(1, v * 0.92 + 0.06)) ** 0.8, v * 0.95 * (1 - 0.28 * v * v), v * v * 0.5 + Math.abs(u) * 0.06);
    }
    g.computeVertexNormals();
    return g;
  });
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4 + seed, s = h * (0.55 + 0.45 * Math.abs(Math.sin(i * 3.7 + seed))) / 1.1;
    k.add('leaf', leaf, x, y + 0.3, z, a, -0.12 + 0.38 * Math.abs(Math.sin(i * 1.7)), 0, s, s, s);
  }
}
export function art(seed) {
  const m = new T.MeshStandardMaterial({
    roughness: 0.75,
    map: canvasMap(384, 288, (c) => {
      const r = (n) => Math.abs(Math.sin(seed * 91.7 + n * 47.3) * 9317) % 1, hue = 18 + r(1) * 30, sea = c.createLinearGradient(0, 0, 0, 288);
      sea.addColorStop(0, `hsl(${200 + r(2) * 30} 24% ${22 + r(3) * 22}%)`);
      sea.addColorStop(0.56, `hsl(${hue} 46% ${44 + r(4) * 20}%)`);
      sea.addColorStop(0.58, `hsl(${205 + r(5) * 20} 30% 20%)`);
      sea.addColorStop(1, `hsl(${210} 34% 9%)`);
      c.fillStyle = sea;
      c.fillRect(0, 0, 384, 288);
      for (let i = 0; i < 1400; i++) {
        const x = Math.random() * 384, y = Math.random() * 288;
        c.fillStyle = `hsl(${y < 160 ? hue : 206} ${20 + Math.random() * 30}% ${y < 160 ? 40 + Math.random() * 30 : 8 + Math.random() * 22}% / .28)`;
        c.fillRect(x, y, 8 + Math.random() * 38, 1.5 + Math.random() * 3);
      }
      const bx = 90 + r(6) * 200;
      c.fillStyle = '#1b1512';
      c.beginPath();
      c.moveTo(bx - 34, 170); c.lineTo(bx + 36, 170); c.lineTo(bx + 26, 184); c.lineTo(bx - 24, 184); c.fill();
      c.fillStyle = '#d9c9a4';
      c.beginPath(); c.moveTo(bx, 92); c.lineTo(bx + 30, 164); c.lineTo(bx, 164); c.fill();
      c.beginPath(); c.moveTo(bx - 4, 104); c.lineTo(bx - 26, 164); c.lineTo(bx - 4, 164); c.fill();
    }),
  });
  return m;
}
export function picture(k, x, y, z, ry, w, h, material) {
  const c = Math.cos(ry), s = Math.sin(ry), put = (m, u, v, d, a, b, t) => k.box(m, x + u * c + d * s, y + v, z - u * s + d * c, a, b, t, 0.01, ry);
  for (const e of [-1, 1]) {
    put('brass', 0, (e * h) / 2, 0.02, w + 0.07, 0.05, 0.045);
    put('brass', (e * w) / 2, 0, 0.02, 0.05, h + 0.07, 0.045);
  }
  k.add(material, new T.PlaneGeometry(w, h), x + 0.018 * s, y, z + 0.018 * c, ry);
}
// The city at night, painted on a panel behind the windows.
export function skyline() {
  const f = fabrics();
  return (f.night ??= new T.MeshBasicMaterial({
    map: canvasMap(1024, 512, (c) => {
      const sky = c.createLinearGradient(0, 0, 0, 512);
      sky.addColorStop(0, '#05070d');
      sky.addColorStop(0.62, '#141826');
      sky.addColorStop(1, '#3a2620');
      c.fillStyle = sky;
      c.fillRect(0, 0, 1024, 512);
      for (let layer = 0; layer < 3; layer++)
        for (let x = -20; x < 1024; ) {
          const w = 34 + Math.random() * 70, top = 170 + layer * 75 + Math.random() * 120;
          c.fillStyle = ['#0b0e17', '#0a0b12', '#06070b'][layer];
          c.fillRect(x, top, w, 512);
          for (let a = x + 5; a < x + w - 5; a += 8)
            for (let b = top + 8; b < 512; b += 11)
              if (Math.random() < 0.085 + layer * 0.02) {
                c.fillStyle = Math.random() < 0.8 ? '#d99a4e' : '#93b1d6';
                c.fillRect(a, b, 4, 5);
              }
          x += w + Math.random() * 12;
        }
      for (let i = 0; i < 3; i++) {
        const x = 150 + i * 320 + Math.random() * 90, g = c.createRadialGradient(x, 400, 4, x, 400, 120);
        g.addColorStop(0, '#ff8a3a');
        g.addColorStop(1, '#ff6a1a00');
        c.fillStyle = g;
        c.fillRect(x - 120, 280, 240, 232);
      }
    }),
  }));
}

// Bowl, seat, cistern and flush. `only` casts the whole thing in one material.
export function toilet(k, only = null) {
  const m = (name) => only ?? name;
  k.turn(m('ceramic'), [[0, 0], [0.13, 0], [0.135, 0.03], [0.1, 0.12], [0.11, 0.22], [0.19, 0.34], [0.2, 0.39], [0.17, 0.395], [0.13, 0.3], [0, 0.26]], 0.5, 0.02, 0.5, 48, 1.28, 0.98);
  k.add(m('white'), new T.TorusGeometry(0.165, 0.022, 16, 56), 0.51, 0.425, 0.5, 0, PI / 2, 0, 1.28, 1, 0.8);
  k.box(m('white'), 0.29, 0.62, 0.5, 0.035, 0.42, 0.36, 0.016, 0, 0, 0.14);
  k.box(m('ceramic'), 0.13, 0.6, 0.5, 0.2, 0.4, 0.42, 0.04);
  k.box(m('ceramic'), 0.13, 0.815, 0.5, 0.225, 0.045, 0.45, 0.02);
  k.rod(m('chrome'), 0.13, 0.845, 0.5, 0.025, 0.02);
  if (!only) k.rod(m('white'), 0.09, 0.78, 0.94, 0.055, 0.11, 'z', 36);
  if (!only) k.rod(m('chrome'), 0.05, 0.78, 0.94, 0.008, 0.16, 'z');
}
// --- A guest room, 5.95 by 6.2 metres. x runs along the hall, z towards the window ------
// What a mirror or polished gold sees indoors: a lit room, not the night sky.
let echo;
export function roomEcho() {
  if (echo) return echo;
  echo = canvasMap(512, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    for (const [q, s] of [[0, '#8d8068'], [0.34, '#a08f70'], [0.4, '#6f5c42'], [0.62, '#4e3d2a'], [0.66, '#2a1f16'], [1, '#15100c']]) g.addColorStop(q, s);
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 256);
    c.fillStyle = '#1b1512';
    c.fillRect(300, 78, 54, 92);
    c.fillStyle = '#3a2c1f';
    c.fillRect(60, 84, 80, 44);
    for (const [x, y, r] of [[180, 74, 34], [430, 80, 28], [256, 14, 60]]) {
      const l = c.createRadialGradient(x, y, 2, x, y, r);
      l.addColorStop(0, '#fff3d4');
      l.addColorStop(0.3, '#ffdca0cc');
      l.addColorStop(1, '#ffc87800');
      c.fillStyle = l;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  echo.mapping = T.EquirectangularReflectionMapping;
  echo.repeat.set(1, 1);
  return echo;
}
export const ROOM = { w: 5.95, d: 6.2, h: 2.85, door: 3.1 };
// The fabric of a room. What stands in it comes from Rooms.js.
export function guestRoom(flip) {
  const k = batch(3), { w: W, d: D, h: H } = ROOM;
  k.box('carpet', W / 2, -0.03, D / 2, W, 0.06, D, 0);
  k.box('ceiling', W / 2, H + 0.03, D / 2, W, 0.06, D, 0);
  // Shell: papered walls with skirting and cornice, and a plastered bathroom.
  k.box('damask', 0.02, H / 2, 4.55, 0.04, H, 3.3, 0);
  k.box('damask', W - 0.02, H / 2, D / 2, 0.04, H, D, 0);
  const face = (m, x, z, ry, len, h = H, y = h / 2) => k.add(m, new T.PlaneGeometry(len, h), x, y, z, ry);
  face('damask', (2.42 + 2.55) / 2, 0.004, 0, 0.16);
  face('damask', (3.65 + W) / 2, 0.004, 0, W - 3.65);
  face('damask', 3.1, 0.004, 0, 1.1, H - 2.16, 2.16 + (H - 2.16) / 2);
  // Partition round the bathroom, with an open doorway onto the passage.
  for (const [z0, z1] of [[0, 1.5], [2.42, 2.96]]) {
    k.box('damask', 2.4, H / 2, (z0 + z1) / 2, 0.06, H, z1 - z0, 0);
    k.box('tile', 2.34, H / 2, (z0 + z1) / 2, 0.06, H, z1 - z0, 0);
  }
  k.box('damask', 2.4, 2.5, 1.96, 0.06, 0.7, 0.92, 0);
  k.box('tile', 2.34, 2.5, 1.96, 0.06, 0.7, 0.92, 0);
  k.box('damask', 1.21, H / 2, 2.98, 2.42, H, 0.06, 0);
  k.box('tile', 1.15, H / 2, 2.92, 2.3, H, 0.06, 0);
  for (const z of [1.46, 2.46]) k.box('walnut', 2.37, 1.07, z, 0.19, 2.14, 0.08, 0.012);
  k.box('walnut', 2.37, 2.17, 1.96, 0.19, 0.1, 1.08, 0.012);
  const wrap = [[2.43, 0, 2.43, 1.42], [2.43, 2.5, 2.43, 3.01], [2.43, 3.01, 0.04, 3.01], [0.04, 3.01, 0.04, D], [0.04, D - 0.02, W - 0.04, D - 0.02], [W - 0.04, D, W - 0.04, 0], [W, 0.006, 3.66, 0.006]];
  for (const [i, [a, b, c, d]] of wrap.entries()) {
    k.run('white', base, a, b, c, d, 0, 1);
    if (i !== 1) k.run('white', crown, a, b, i ? c : c, i ? d : 3.01, H, 1);
  }
  // --- Bathroom
  k.box('marble', 1.18, 0.004, 1.46, 2.34, 0.03, 2.9, 0);
  face('tile', 0.004, 1.46, PI / 2, 2.92);
  face('tile', 1.18, 0.004, 0, 2.36);
  k.box('white', 1.18, H + 0.0, 1.46, 2.34, 0.02, 2.9, 0);
  // Tub: a rolled rim lofted down to a rounded basin.
  {
    const rings = [[0.38, 0.82, 0], [0.4, 0.84, 0.05], [0.4, 0.84, 0.5], [0.41, 0.85, 0.55], [0.4, 0.84, 0.575], [0.36, 0.8, 0.575], [0.34, 0.78, 0.55], [0.32, 0.75, 0.42], [0.3, 0.7, 0.24], [0.24, 0.62, 0.16], [0.02, 0.05, 0.15]], seg = 72, pos = [], index = [];
    rings.forEach(([a, b, y]) => {
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * PI * 2, c = Math.cos(t), s = Math.sin(t), p = 2 / 5;
        pos.push(Math.sign(c) * Math.abs(c) ** p * a, y, Math.sign(s) * Math.abs(s) ** p * b);
      }
    });
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.setIndex(index);
    g.computeVertexNormals();
    k.add('ceramic', g, 0.44, 0.02, 2.03);
    k.pipe('chrome', [[0.05, 0.72, 2.03], [0.1, 0.76, 2.03], [0.2, 0.75, 2.03], [0.24, 0.69, 2.03]], 0.018, 14);
    for (const z of [1.92, 2.14]) k.turn('chrome', [[0, 0], [0.03, 0], [0.034, 0.02], [0.02, 0.05], [0, 0.055]], 0.06, 0.68, z, 24);
    k.pipe('chrome', [[0.05, 1.98, 2.03], [0.16, 2.06, 2.03], [0.24, 2.02, 2.03]], 0.012, 12);
    k.turn('chrome', [[0, 0.03], [0.03, 0.03], [0.09, 0.006], [0.09, 0], [0, 0]], 0.26, 1.98, 2.03, 36);
    k.rod('chrome', 0.935, 2.08, 2.03, 0.012, 1.84, 'z');
    // Shower curtain in deep folds, drawn to one end.
    const cg = new T.PlaneGeometry(0.72, 1.85, 72, 8), { position } = cg.attributes;
    for (let i = 0; i < position.count; i++) position.setZ(i, 0.045 * Math.sin(position.getX(i) * 62) * (1.15 - 0.2 * (position.getY(i) / 1.85)));
    cg.computeVertexNormals();
    k.add('sheet', cg, 0.935, 1.13, 1.52, PI / 2);
    k.add('sheet', cg, 0.937, 1.13, 1.52, -PI / 2);
  }
  toilet(k);
  // Vanity with a marble top, sunken basin, mirror and towels.
  k.box('walnut', 1.62, 0.42, 0.28, 1.16, 0.78, 0.5, 0.012);
  for (const x of [1.34, 1.9]) {
    k.box('walnut', x, 0.44, 0.535, 0.5, 0.62, 0.02, 0.008);
    k.rod('brass', x + (x < 1.6 ? 0.18 : -0.18), 0.5, 0.56, 0.006, 0.16);
  }
  k.box('marble', 1.62, 0.835, 0.29, 1.22, 0.045, 0.56, 0.014);
  k.turn('ceramic', [[0.2, 0], [0.225, 0.05], [0.235, 0.12], [0.225, 0.125], [0.21, 0.09], [0.15, 0.03], [0, 0.02]], 1.62, 0.855, 0.3, 56, 1.15, 0.86);
  k.pipe('chrome', [[1.62, 0.855, 0.09], [1.62, 1.08, 0.08], [1.62, 1.12, 0.17], [1.62, 1.05, 0.22]], 0.014, 14);
  for (const s of [-1, 1]) k.turn('chrome', [[0, 0], [0.022, 0], [0.022, 0.035], [0.034, 0.045], [0.034, 0.06], [0, 0.065]], 1.62 + s * 0.13, 0.855, 0.09, 24);
  k.box('mirror', 1.62, 1.62, 0.02, 0.98, 1.0, 0.012, 0.004);
  for (const s of [-1, 1]) {
    k.box('brass', 1.62 + s * 0.51, 1.62, 0.024, 0.04, 1.08, 0.03, 0.01);
    k.box('brass', 1.62, 1.62 + s * 0.52, 0.024, 1.06, 0.04, 0.03, 0.01);
    k.rod('shade', 1.62 + s * 0.6, 1.7, 0.1, 0.042, 0.24, 'y', 28);
    k.box('brass', 1.62 + s * 0.6, 1.54, 0.05, 0.05, 0.07, 0.1, 0.012);
  }
  for (const [i, x] of [1.16, 2.06].entries()) for (let j = 0; j < 3; j++) k.box('sheet', x + 0.01 * j * (i ? 1 : -1), 0.885 + j * 0.05, 0.28, 0.24, 0.05, 0.16, 0.022);
  k.rod('chrome', 1.1, 1.25, 2.86, 0.01, 0.62, 'x');
  k.box('sheet', 1.1, 1.0, 2.86, 0.46, 0.56, 0.035, 0.016);
  for (const [i, x] of [1.32, 1.39, 1.85].entries()) k.turn(i ? 'red' : 'glass', [[0, 0], [0.022, 0], [0.024, 0.01], [0.022, 0.08], [0.009, 0.1], [0.009, 0.12], [0, 0.12]], x, 0.857, 0.12, 20);
  k.box('sheet', 1.35, 0.02, 1.35, 0.8, 0.025, 0.5, 0.012);
  // Reading corner by the window.
  k.turn('brass', [[0, 0], [0.15, 0], [0.15, 0.015], [0.03, 0.03], [0.012, 0.05], [0.012, 1.5], [0, 1.5]], 0.3, 0, 5.02);
  k.turn('shade', [[0.21, 1.38], [0.14, 1.68], [0.137, 1.68], [0.206, 1.38]], 0.3, 0, 5.02, 48);
  k.turn('walnut', [[0, 0], [0.16, 0], [0.16, 0.02], [0.03, 0.05], [0.025, 0.48], [0.22, 0.5], [0.22, 0.525], [0, 0.525]], 1.45, 0, 5.72);
  k.turn('ceramic', [[0, 0], [0.03, 0], [0.042, 0.03], [0.045, 0.075], [0.041, 0.075], [0.036, 0.03], [0, 0.012]], 1.42, 0.525, 5.7, 32);
  // Wardrobe along the hall wall, one door ajar.
  k.box('walnut', 4.86, 1.13, 0.34, 1.96, 2.2, 0.58, 0.012);
  for (let i = 0; i < 4; i++) {
    const x = 4.12 + i * 0.49;
    k.box('walnut', x, 1.13, 0.645, 0.475, 2.1, 0.028, 0.008);
    for (const [y, h] of [[0.62, 0.86], [1.63, 0.96]]) {
      k.box('walnut', x, y, 0.664, 0.33, h, 0.012, 0.005);
      for (const s of [-1, 1]) k.box('brass', x + s * 0.17, y, 0.664, 0.006, h, 0.012, 0.002);
    }
    k.rod('brass', x + (i % 2 ? -0.2 : 0.2), 1.12, 0.69, 0.007, 0.22);
  }
  k.box('walnut', 4.86, 2.26, 0.36, 2.04, 0.06, 0.64, 0.02);
  // Rug and window.
  k.box('runner', 3.3, 0.006, 4.5, 2.4, 0.02, 2.0, 0.004);
  k.box('damask', 0.6, H / 2, D - 0.02, 1.2, H, 0.04, 0);
  k.box('damask', W - 0.48, H / 2, D - 0.02, 0.96, H, 0.04, 0);
  k.box('damask', 3.1, 0.22, D - 0.02, 3.8, 0.44, 0.04, 0);
  k.box('damask', 3.1, H - 0.14, D - 0.02, 3.8, 0.28, 0.04, 0);
  for (let i = 0; i < 4; i++) k.box('white', 1.22 + i * 1.253, 1.5, D - 0.03, 0.05, 2.14, 0.08, 0.012);
  for (const y of [0.46, 1.9, 2.55]) k.box('white', 3.1, y, D - 0.03, 3.82, 0.05, 0.08, 0.012);
  k.box('white', 3.1, 0.45, D - 0.1, 3.9, 0.035, 0.18, 0.012);
  k.box('glass', 3.1, 1.5, D - 0.02, 3.76, 2.06, 0.006, 0);
  k.rod('brass', 3.1, 2.66, D - 0.26, 0.016, 4.5, 'x');
  for (const [x, w] of [[1.24, 0.92], [4.8, 1.18]]) {
    const g = new T.PlaneGeometry(w, 2.58, 110, 16), { position } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      const u = position.getX(i), v = position.getY(i) / 2.58 + 0.5;
      position.setXYZ(i, u * (1 - 0.1 * Math.sin(v * PI)), position.getY(i), (0.05 + 0.02 * (1 - v)) * Math.sin(u * 46 + Math.sin(v * 3 + u * 4) * 0.5));
    }
    g.computeVertexNormals();
    k.add('velvet', g, x, 1.35, D - 0.27, PI);
    k.add('velvet', g, x, 1.35, D - 0.265, 0);
  }
  k.add(skyline(), new T.PlaneGeometry(5.4, 2.5), 3.1, 1.5, D + 0.1, PI);
  // Ceiling rose and fitting, smoke alarm, thermostat.
  k.turn('white', [[0, 0], [0.34, 0], [0.33, -0.02], [0.26, -0.025], [0.24, -0.045], [0.1, -0.05], [0, -0.05]].reverse(), 3.3, H, 3.6, 56);
  k.turn('white', [[0, -0.035], [0.05, -0.035], [0.06, 0], [0, 0]], 3.1, H, 1.2, 28);
  k.box('white', 3.78, 1.4, 0.02, 0.08, 0.11, 0.02, 0.006);
  return k.end({ flip: flip ? W : 0 });
}
// Footprints for movement and shots: x0, x1, z0, z1 and height (0 means a wall).
export const roomSolids = [
  [2.31, 2.43, 0, 1.46, 0], [2.31, 2.43, 2.46, 3.01, 0], [0, 2.43, 2.89, 3.01, 0],
  [0.04, 0.84, 1.18, 2.88, 0.6], [0.02, 0.74, 0.26, 0.74, 0.8], [1.02, 2.22, 0, 0.56, 0.88],
  [3.8, 5.95, 3.0, 4.9, 0.6], [5.42, 5.95, 2.36, 2.88, 0.6], [5.42, 5.95, 5.02, 5.54, 0.6],
  [0.04, 0.66, 3.3, 4.9, 0.78], [0.8, 1.24, 3.92, 4.38, 0.9], [0.3, 1.14, 5.1, 5.95, 0.9], [1.24, 1.66, 5.52, 5.92, 0.55],
  [3.88, 5.84, 0.05, 0.7, 2.3], [2.83, 3.27, 2.9, 3.7, 0.7],
];
// Where something might be left lying: x, height, z.
export const stashes = [
  [5.52, 0.6, 5.12], [0.44, 0.78, 3.9], [2.02, 0.87, 0.42], [4.5, 0.64, 3.5], [4.4, 0.03, 1.05], [0.75, 0.55, 5.45], [1.5, 0.05, 1.5], [3.4, 0.03, 5.6],
];
