import * as T from 'three';
import { lightingFixtures } from '../graphics.js';
import { canvasMap } from '../world.js';
import { batch, fabrics, roomEcho } from '../systems/Suite.js';
import { scanned, tiled } from '../Textures.js';

// Groundwork for the hidden places. Each is modelled round its own origin, far
// outside the city, and built the first time somebody finds it.
let extra;
export function materials() {
  if (extra) return extra;
  const scan = (key, scale, surface, options = {}) => {
    const m = new T.MeshStandardMaterial({ ...tiled(scanned(key), 1, 1), ...options });
    m.userData.scale = scale;
    m.userData.surface = surface;
    return m;
  };
  const glow = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });
  const plain = (surface, color, roughness, metalness = 0, options = {}) => {
    const m = new T.MeshStandardMaterial({ color, roughness, metalness, ...options });
    m.userData.surface = surface;
    return m;
  };
  extra = {
    mossy: scan('mossy', 2.6, 'stone'),
    slab: scan('slab', 2.4, 'concrete'),
    cast: scan('concrete', 3, 'concrete'),
    smooth: scan('concrete', 3.4, 'concrete', { color: 0xb4bac0 }),
    tread: scan('tread', 1.1, 'metal', { metalness: 0.9 }),
    silk: scan('damask', 1.6, 'cloth', { color: 0xfff4dc, emissive: 0x2a241a, roughness: 0.8 }), cream: plain('plaster', 0xcfc8b8, 0.9),
    rust: scan('rust', 1.6, 'painted'),
    foam: plain('cloth', 0x23242a, 0.96), foam2: plain('cloth', 0x4a1f63, 0.96),
    gold: plain('metal', 0xffc04a, 0.16, 1, { envMap: roomEcho(), envMapIntensity: 1.5 }), steel: plain('metal', 0xa9b0b6, 0.3, 1), dark: plain('metal', 0x2a2e33, 0.42, 1),
    enamel: plain('painted', 0xdfe3e4, 0.4), hazard: plain('painted', 0xc99a1e, 0.6), navy: plain('painted', 0x1d2c40, 0.5), rot: plain('wood', 0x4a3b2c, 0.86),
    grime: plain('plaster', 0x6c665a, 0.95), rubber: plain('rubber', 0x18181a, 0.9), screen: plain('glass', 0x05070a, 0.1),
    cold: glow(2.2, 2.7, 3.1), warm: glow(3.2, 2.2, 1.2), red: glow(3.4, 0.24, 0.12), green: glow(0.3, 2.6, 0.7), violet: glow(1.7, 0.45, 3.4), cyan: glow(0.3, 1.9, 2.8), white: glow(2.6, 2.6, 2.6),
  };
  return extra;
}
export const glowing = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });

// Painted lettering. `lit` glows by itself; otherwise the sign takes the light.
export function sign(lines, { w = 1, h = 0.3, lit = 0, ink = '#fff', back = null, font = '300 90px Inter,Helvetica,Arial', px = 512 } = {}) {
  const map = canvasMap(px, Math.round((px * h) / w), (c, W = px, H = Math.round((px * h) / w)) => {
    if (back) {
      c.fillStyle = back;
      c.fillRect(0, 0, W, H);
    }
    c.fillStyle = ink;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const list = [].concat(lines);
    list.forEach((line, i) => {
      c.font = font;
      c.fillText(line, W / 2, (H * (i + 0.5)) / list.length + 4, W * 0.94);
    });
  });
  const material = lit
    ? new T.MeshBasicMaterial({ map, transparent: !back, color: new T.Color(lit, lit, lit), depthWrite: !!back })
    : new T.MeshStandardMaterial({ map, transparent: !back, roughness: 0.75, depthWrite: !!back });
  if (!back && lit) material.blending = T.AdditiveBlending;
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), material);
  mesh.layers.set(1);
  return mesh;
}

export function ground({ scene, world, nav }, cx, cz, tall) {
  const root = new T.Group(), k = batch(3), lights = [], spots = [], { ...own } = { ...fabrics(), ...materials() };
  root.position.set(cx, 0, cz);
  root.visible = false;
  scene.add(root);
  const mat = (m) => (typeof m === 'string' ? own[m] : m);
  const o = {
    root, k, lights, spots, cx, cz, tall,
    m: own,
    box: (m, ...rest) => k.box(mat(m), ...rest),
    add: (m, ...rest) => k.add(mat(m), ...rest),
    rod: (m, ...rest) => k.rod(mat(m), ...rest),
    turn: (m, ...rest) => k.turn(mat(m), ...rest),
    pipe: (m, ...rest) => k.pipe(mat(m), ...rest),
    ball: (m, ...rest) => k.ball(mat(m), ...rest),
    at: (x, z, y = 0) => new T.Vector3(cx + x, y, cz + z),
    solid(x0, z0, x1, z1, h = 0) {
      return nav.obstacle(cx + (x0 + x1) / 2, cz + (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(z1 - z0), h || tall + 3);
    },
    // A straight wall between two points, solid from floor to ceiling.
    wall(m, x0, z0, x1, z1, { h = tall, y = 0, thick = 0.2, solid = true } = {}) {
      const w = Math.max(thick, Math.abs(x1 - x0)), d = Math.max(thick, Math.abs(z1 - z0));
      o.box(m, (x0 + x1) / 2, y + h / 2, (z0 + z1) / 2, w, h, d, 0);
      return solid ? o.solid((x0 + x1) / 2 - w / 2, (z0 + z1) / 2 - d / 2, (x0 + x1) / 2 + w / 2, (z0 + z1) / 2 + d / 2) : null;
    },
    floor(m, x0, z0, x1, z1, y = 0) {
      o.box(m, (x0 + x1) / 2, y - 0.05, (z0 + z1) / 2, x1 - x0, 0.1, z1 - z0, 0);
    },
    roof(m, x0, z0, x1, z1, y = tall) {
      o.box(m, (x0 + x1) / 2, y + 0.05, (z0 + z1) / 2, x1 - x0, 0.1, z1 - z0, 0);
    },
    light(x, y, z, color, power, range) {
      const l = lightingFixtures.fixture(color, power, range);
      l.userData = { indoor: true, off: true, power };
      l.position.set(cx + x, y, cz + z);
      world.lights.fixture(l);
      lights.push(l);
      return l;
    },
    spot(id, x, z, reach, title, act, shown = () => true) {
      const spot = { id, at: o.at(x, z), reach, title, act, shown };
      spots.push(spot);
      return spot;
    },
    // A piece that moves by itself, built from its own batch.
    piece(build, x = 0, y = 0, z = 0) {
      const kit = batch(3), g = new T.Group();
      const via = (name) => (m, ...rest) => kit[name](mat(m), ...rest);
      build({ box: via('box'), add: via('add'), rod: via('rod'), turn: via('turn'), pipe: via('pipe'), ball: via('ball') });
      g.add(kit.end());
      g.position.set(x, y, z);
      root.add(g);
      return g;
    },
    place(mesh, x, y, z, ry = 0, rx = 0) {
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, 0, 'YXZ');
      mesh.traverse((c) => c.layers.set(1));
      root.add(mesh);
      return mesh;
    },
    finish() {
      root.add(k.end());
    },
    show(on) {
      root.visible = on;
      for (const l of lights) l.userData.off = !on || !!l.userData.dead;
    },
    // Switch a lamp without touching the light count.
    dim(l, amount) {
      l.userData.dead = amount <= 0;
      l.userData.off = !root.visible || l.userData.dead;
      l.intensity = l.userData.power * amount;
    },
  };
  return o;
}

// Shared furniture for more than one place.
export function shelf(o, x, z, ry, w = 1.6, tiers = 4, mat = 'steel') {
  const c = Math.cos(ry), s = Math.sin(ry), put = (m, u, y, v, a, b, d, r = 0.006) => o.box(m, x + u * c + v * s, y, z - u * s + v * c, a, b, d, r, ry);
  for (const e of [-1, 1]) for (const f of [-1, 1]) put(mat, (e * (w - 0.05)) / 2, 1, f * 0.2, 0.045, 2, 0.045);
  for (let i = 0; i < tiers; i++) put(mat, 0, 0.12 + (i * 1.8) / (tiers - 1), 0, w, 0.03, 0.46);
  return (tier, u) => [x + u * c, 0.135 + (tier * 1.8) / (tiers - 1), z - u * s];
}
export function crate(o, x, y, z, s = 0.6, ry = 0, m = 'rot') {
  o.box(m, x, y + s / 2, z, s * 0.96, s * 0.96, s * 0.96, 0.01, ry);
  for (const e of [0, 1]) for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const a = (u * s) / 2.06, b = (v * s) / 2.06, px = x + a * Math.cos(ry) + b * Math.sin(ry), pz = z - a * Math.sin(ry) + b * Math.cos(ry);
    if (!e) o.box(m, px, y + s / 2, pz, 0.06, s, 0.06, 0.008, ry);
  }
  for (const h of [0.04, s - 0.04]) for (const v of [-1, 1]) {
    const b = (v * s) / 2.02;
    o.box(m, x + b * Math.sin(ry), y + h, z + b * Math.cos(ry), s, 0.08, 0.03, 0.006, ry);
  }
}
export function tube(o, x, y, z, len, axis = 'x', m = 'cold') {
  o.box('enamel', x, y + 0.045, z, axis === 'x' ? len : 0.16, 0.05, axis === 'x' ? 0.16 : len, 0.012);
  o.rod(m, x, y, z, 0.018, len - 0.1, axis, 14);
}
export function tyre(o, x, y, z, r = 0.34, w = 0.27, flat = true, rim = 'gold') {
  const a = flat ? [0, 0, 0] : [Math.PI / 2, 0, Math.PI / 2];
  const g = new T.LatheGeometry([[r * 0.66, -w / 2], [r * 0.9, -w / 2], [r * 0.985, -w * 0.4], [r, -w * 0.2], [r, w * 0.2], [r * 0.985, w * 0.4], [r * 0.9, w / 2], [r * 0.66, w / 2]].map(([p, q]) => new T.Vector2(p, q)), 56);
  o.add('rubber', g, x, y, z, ...a);
  o.add(rim, new T.TorusGeometry(r * 0.64, 0.016, 12, 48).rotateX(Math.PI / 2), x, y + (flat ? w * 0.42 : 0), z, ...a);
  for (let i = 0; i < 10; i++) if (flat) o.box(rim, x + Math.cos(i * 0.628) * r * 0.33, y + w * 0.3, z - Math.sin(i * 0.628) * r * 0.33, r * 0.62, 0.02, 0.035, 0.006, i * 0.628);
}
