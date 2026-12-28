import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasMap } from '../world.js';
import { lightingFixtures } from '../graphics.js';
import { bark, facingBrick, limestone, litWindow, tiled } from '../Textures.js';

// The Harbor Exchange takes a corner lot across the avenue from Hollow Park.
// It is modelled with the front on z = 0 facing -z, then turned to face south.
// The front and the avenue side have full elevations; the rest are party walls.
const FLOOR = 0.14,
  GROUND = 4.7,
  STOREY = 3.75,
  UPPER = 3,
  TOP = GROUND + STOREY * UPPER + 0.5;
export function buildExchange(scene, lights, fabric, parcel) {
  const width = parcel.x1 - parcel.x0,
    depth = parcel.z1 - parcel.z0,
    group = new T.Group();
  group.name = 'Harbor Exchange';
  group.position.set((parcel.x0 + parcel.x1) / 2, FLOOR, parcel.z1);
  group.rotation.y = Math.PI;
  group.updateMatrixWorld(true);
  scene.add(group);
  const world = (x, y, z) => group.localToWorld(new T.Vector3(x, y, z));

  const glow = (seed) => new T.MeshStandardMaterial({ ...litWindow(seed), emissive: 0xffffff, emissiveIntensity: 0.95 });
  const skins = {
    brick: new T.MeshStandardMaterial({ ...tiled(facingBrick(), 0.46, 0.46), normalScale: new T.Vector2(1.1, 1.1) }),
    stone: new T.MeshStandardMaterial({ ...tiled(limestone(), 0.5, 0.5), color: 0xd8c9b2 }),
    dark: new T.MeshStandardMaterial({ ...tiled(limestone(), 0.7, 0.7), color: 0x5a5a58 }),
    sash: new T.MeshStandardMaterial({ color: 0x1b2a26, roughness: 0.55, metalness: 0.15 }),
    iron: new T.MeshStandardMaterial({ color: 0x23272a, roughness: 0.5, metalness: 0.7 }),
    rust: new T.MeshStandardMaterial({ color: 0x5a3322, roughness: 0.85, metalness: 0.35 }),
    timber: new T.MeshStandardMaterial({ ...tiled(bark(), 1, 1), color: 0xa58a6a }),
    canvas: new T.MeshStandardMaterial({ color: 0x6b6246, roughness: 0.95 }),
    glass: new T.MeshStandardMaterial({ color: 0x0d1417, roughness: 0.12, metalness: 0.55, envMapIntensity: 2.2 }),
    lit0: glow(1),
    lit1: glow(2),
    lit2: glow(5),
  };
  const parts = Object.fromEntries(Object.keys(skins).map((k) => [k, []]));
  let facade = new T.Matrix4();
  function add(skin, g, uv = true) {
    g = g.index ? g.toNonIndexed() : g;
    if (uv) {
      // Box projection in metres, so bricks keep their size on every part.
      const p = g.attributes.position, n = g.attributes.normal, out = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i));
        out[i * 2] = x > y && x > z ? p.getZ(i) : p.getX(i);
        out[i * 2 + 1] = y > x && y > z ? p.getZ(i) : p.getY(i);
      }
      g.setAttribute('uv', new T.BufferAttribute(out, 2));
    }
    parts[skin].push(g.applyMatrix4(facade));
  }
  const box = (skin, x, y, z, w, h, d) => add(skin, new T.BoxGeometry(w, h, d).translate(x, y, z));
  // A chamfered block catches the light along its arrises.
  function slab(skin, x, y, z, w, h, d, bevel = 0.025) {
    const s = new T.Shape(), a = w / 2 - bevel, b = h / 2 - bevel;
    s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath();
    add(skin, new T.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(x, y, z - d / 2 + bevel));
  }
  function rod(skin, a, b, r, sides = 10) {
    const from = new T.Vector3(...a), d = new T.Vector3(...b).sub(from), g = new T.CylinderGeometry(r, r, d.length(), sides);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()));
    add(skin, g.translate(...from.addScaledVector(d, 0.5).toArray()), false);
  }
  // Horizontal mouldings are one extruded profile rather than stacked boxes.
  function moulding(skin, span, y, profile, inset = 0) {
    const s = new T.Shape(profile.map(([out, up]) => new T.Vector2(out, up)));
    add(skin, new T.ExtrudeGeometry(s, { depth: span, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-span / 2, y, inset));
  }
  const arched = (x, base, w, h, rise) => {
    const p = new T.Path();
    p.moveTo(x - w / 2, base); p.lineTo(x + w / 2, base); p.lineTo(x + w / 2, base + h);
    p.quadraticCurveTo(x, base + h + rise * 2, x - w / 2, base + h);
    p.closePath();
    return p;
  };
  const pane = (skin, x, y, z, w, h) => {
    const g = new T.PlaneGeometry(w, h).rotateY(Math.PI).translate(x, y, z).toNonIndexed();
    parts[skin].push(g.applyMatrix4(facade));
  };
  let count = 0;
  const lighting = () => ['glass', 'lit0', 'glass', 'glass', 'lit1', 'glass', 'lit2', 'glass', 'glass', 'glass', 'lit0', 'glass', 'glass'][count++ % 13];

  function elevation(span, bays, front) {
    const bay = span / bays, wall = new T.Shape(), openings = [];
    wall.moveTo(-span / 2, 0); wall.lineTo(span / 2, 0); wall.lineTo(span / 2, TOP + 0.7); wall.lineTo(-span / 2, TOP + 0.7); wall.closePath();
    for (let i = 0; i < bays; i++) {
      const x = (i + 0.5) * bay - span / 2, door = front && i === 2;
      openings.push({ x, base: door ? 0.18 : 0.95, w: 2.9, h: door ? 3 : 2.25, rise: 0.42, shop: true, door });
      for (let f = 0; f < UPPER; f++) for (const s of [-1, 1]) openings.push({ x: x + s * 0.83, base: GROUND + 0.95 + f * STOREY, w: 1.12, h: 1.85, rise: 0.17, top: f === UPPER - 1 });
    }
    for (const o of openings) wall.holes.push(arched(o.x, o.base, o.w, o.h, o.rise));
    add('brick', new T.ExtrudeGeometry(wall, { depth: 0.42, bevelEnabled: false, curveSegments: 14 }));
    for (const o of openings) {
      const { x, base, w, h, rise } = o, crown = base + h + rise, skin = lighting(), full = h + rise;
      pane(skin, x, base + full / 2, 0.33, w, full);
      // Gauged brick voussoirs with a stone key and a weathered sill.
      const n = o.shop ? 17 : 9;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n - 0.5, key = k === (n - 1) / 2, y = base + h + rise * (1 - 4 * t * t), tall = key ? 0.46 : 0.34;
        const g = new T.BoxGeometry((w * 1.09) / n - 0.022, tall, 0.13).rotateZ(-t * (o.shop ? 0.95 : 0.62)).translate(x + t * w * 1.07, y + tall / 2 - 0.02, -0.035);
        add(key ? 'stone' : 'brick', g);
      }
      if (!o.door) slab('stone', x, base - 0.07, -0.06, w + 0.3, 0.15, 0.36);
      // Sashes: frame, meeting rail and slim glazing bars stand off the glass.
      for (const s of [-1, 1]) box('sash', x + s * (w / 2 - 0.045), base + full / 2, 0.25, 0.09, full, 0.12);
      box('sash', x, base + 0.05, 0.25, w, 0.1, 0.12);
      box('sash', x, base + h, 0.24, w, 0.085, 0.12);
      if (o.shop) {
        for (let k = 1; k < 4; k++) box('sash', x - w / 2 + (w * k) / 4, base + full / 2, 0.27, 0.05, full, 0.07);
        if (o.door) {
          for (const s of [-1, 1]) {
            slab('sash', x + s * 0.71, base + 1.36, 0.14, 1.36, 2.7, 0.09);
            pane(skin === 'glass' ? 'lit1' : skin, x + s * 0.71, base + 1.75, 0.085, 0.92, 1.5);
            for (const y of [0.42, 0.72]) slab('sash', x + s * 0.71, base + y, 0.09, 0.94, 0.2, 0.05);
            rod('stone', [x + s * 0.13, base + 1.05, 0.03], [x + s * 0.13, base + 1.5, 0.03], 0.02);
          }
          slab('stone', x, 0.06, -0.42, 4, 0.12, 0.84);
          slab('stone', x, 0.16, -0.24, 3.5, 0.1, 0.5);
        }
      } else {
        box('sash', x, base + h * 0.52, 0.22, w, 0.075, 0.13);
        box('sash', x, base + full * 0.5, 0.28, 0.035, full, 0.05);
        for (const y of [0.26, 0.77]) box('sash', x, base + h * y, 0.28, w, 0.03, 0.05);
        // Corbelled brick under each sill.
        for (let k = 0; k < 4; k++) box('brick', x, base - 0.2 - k * 0.075, -0.03 + k * 0.006, w * (0.94 - k * 0.09), 0.066, 0.09);
      }
      if (o.top) for (const s of [-1, 1]) box('stone', x + s * (w / 2 + 0.12), crown - 0.32, -0.05, 0.16, 0.24, 0.12);
    }
    // Piers rise through the upper storeys. The ground floor is rusticated.
    for (let i = 0; i <= bays; i++) {
      const x = T.MathUtils.clamp(i * bay - span / 2, -span / 2 + 0.42, span / 2 - 0.42);
      for (let k = 0; k < 9; k++) slab('stone', x, 0.32 + k * 0.45, -0.07, 0.94 + (k % 2) * 0.16, 0.415, 0.3);
      slab('dark', x, 0.17, -0.1, 1.24, 0.34, 0.4);
      box('brick', x, GROUND + (TOP - GROUND) / 2, -0.07, 0.74, TOP - GROUND, 0.15);
      slab('stone', x, TOP - 0.55, -0.1, 0.96, 0.22, 0.24);
      slab('stone', x, GROUND + 0.3, -0.1, 0.96, 0.26, 0.24);
    }
    moulding('stone', span + 0.5, GROUND - 0.42, [[0, 0], [0.16, 0], [0.2, 0.08], [0.2, 0.22], [0.36, 0.3], [0.4, 0.42], [0, 0.46]]);
    for (let f = 1; f < UPPER; f++) moulding('stone', span + 0.2, GROUND + f * STOREY + 0.12, [[0, 0], [0.1, 0.03], [0.13, 0.15], [0, 0.2]]);
    // Crowning cornice on scrolled brackets, over a dentil course.
    moulding('stone', span + 1.3, TOP + 0.02, [[0, 0], [0.12, 0], [0.18, 0.12], [0.62, 0.2], [0.66, 0.34], [0.78, 0.46], [0.78, 0.55], [0, 0.6]]);
    for (let x = -span / 2 + 0.14; x < span / 2; x += 0.3) box('stone', x, TOP - 0.1, -0.09, 0.16, 0.17, 0.18);
    for (let i = 0; i < bays * 4 + 1; i++) {
      const s = new T.Shape();
      s.moveTo(0, 0); s.quadraticCurveTo(-0.16, 0.02, -0.17, 0.2); s.quadraticCurveTo(-0.24, 0.36, -0.52, 0.36); s.lineTo(-0.52, 0.46); s.lineTo(0, 0.46); s.closePath();
      add('stone', new T.ExtrudeGeometry(s, { depth: 0.15, bevelEnabled: false, curveSegments: 8 }).rotateY(-Math.PI / 2).translate((i / (bays * 4)) * (span - 0.4) - span / 2 + 0.28, TOP - 0.28, 0));
    }
    slab('stone', 0, TOP + 0.78, 0.16, span + 0.2, 0.14, 0.56);
  }
  elevation(width, 5, true);
  facade = new T.Matrix4().makeRotationY(-Math.PI / 2).setPosition(width / 2, 0, depth / 2);
  elevation(depth, 5, false);

  // Cast-iron fire escape on the avenue side.
  for (let f = 0; f < UPPER; f++) {
    const y = GROUND + 0.62 + f * STOREY, z = -0.75, half = 3.1;
    for (let k = 0; k < 16; k++) box('iron', 0, y, z - 0.52 + k * 0.069, half * 2, 0.028, 0.03);
    for (const e of [-1, 1]) { rod('iron', [e * half, y, -1.28], [e * half, y - 0.85, 0], 0.024); box('iron', e * half, y - 0.03, z, 0.05, 0.07, 1.1); }
    for (const h of [0.5, 0.98]) { rod('iron', [-half, y + h, -1.28], [half, y + h, -1.28], 0.019); for (const e of [-1, 1]) rod('iron', [e * half, y + h, -1.28], [e * half, y + h, 0], 0.019); }
    for (let k = 0; k <= 40; k++) rod('iron', [-half + (k / 40) * half * 2, y, -1.28], [-half + (k / 40) * half * 2, y + 0.98, -1.28], 0.009, 6);
    if (f < UPPER - 1) {
      const s = f % 2 ? 1 : -1;
      for (const w of [-0.98, -0.42]) rod('iron', [-s * 2.5, y, w], [s * 1.7, y + STOREY, w], 0.03);
      for (let k = 1; k < 17; k++) box('iron', -s * 2.5 + s * 4.2 * (k / 17), y + STOREY * (k / 17), -0.7, 0.24, 0.022, 0.55);
    }
  }
  facade = new T.Matrix4();
  // Party walls, parapets and the roof deck.
  box('brick', -width / 2 + 0.2, (TOP + 0.7) / 2, depth / 2, 0.4, TOP + 0.7, depth);
  box('brick', 0, (TOP + 0.7) / 2, depth - 0.2, width, TOP + 0.7, 0.4);
  box('dark', 0, TOP - 0.09, depth / 2, width - 0.3, 0.18, depth - 0.3);
  slab('stone', -width / 2 + 0.2, TOP + 0.78, depth / 2, 0.56, 0.14, depth);
  slab('stone', 0, TOP + 0.78, depth - 0.2, width, 0.14, 0.56);

  // --- Roof ladder on the pier between the first two bays --------------------
  const ladder = -width / 2 + width / 5, rail = 0.27, off = -0.62;
  for (const s of [-1, 1]) {
    const x = ladder + s * rail;
    rod('iron', [x, 0.25, off], [x, TOP + 0.95, off], 0.032, 14);
    const hoop = new T.CatmullRomCurve3([[x, TOP + 0.95, off], [x, TOP + 1.65, off + 0.12], [x, TOP + 1.85, 0.12], [x, TOP + 1.5, 0.72], [x, TOP, 0.78]].map((v) => new T.Vector3(...v)));
    add('iron', new T.TubeGeometry(hoop, 40, 0.032, 14), false);
    for (let y = 0.8; y < TOP; y += 1.7) { rod('iron', [x, y, off], [x, y, 0], 0.022); slab('iron', x, y, -0.16, 0.12, 0.16, 0.04, 0.008); }
  }
  for (let y = 0.42; y < TOP + 0.9; y += 0.3) rod('iron', [ladder - rail, y, off], [ladder + rail, y, off], 0.017, 12);
  // Safety cage above head height.
  for (let y = 3.1; y < TOP + 0.6; y += 1.15) add('iron', new T.TorusGeometry(0.43, 0.016, 8, 32, Math.PI).rotateX(-Math.PI / 2).scale(0.9, 1, 1.45).translate(ladder, y, off), false);
  for (let k = 1; k < 6; k++) { const a = (k / 6) * Math.PI; rod('iron', [ladder + Math.cos(a) * 0.387, 3.1, off - Math.sin(a) * 0.62], [ladder + Math.cos(a) * 0.387, TOP + 0.4, off - Math.sin(a) * 0.62], 0.012, 8); }

  // --- Roofscape ----------------------------------------------------------------
  const tank = [width * 0.24, depth - 4.6];
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    rod('rust', [tank[0] + i * 1.35, TOP, tank[1] + j * 1.35], [tank[0] + i * 1.05, TOP + 3.4, tank[1] + j * 1.05], 0.085);
    for (const [k, l] of [[-i, j], [i, -j]]) rod('rust', [tank[0] + i * 1.33, TOP + 0.3, tank[1] + j * 1.33], [tank[0] + k * 1.08, TOP + 3.1, tank[1] + l * 1.08], 0.02, 6);
  }
  add('timber', new T.CylinderGeometry(1.86, 1.9, 0.16, 40).translate(tank[0], TOP + 3.45, tank[1]));
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2;
    add('timber', new T.BoxGeometry(0.265, 3, 0.07).rotateX(0.02).translate(0, TOP + 5, 1.75).applyMatrix4(new T.Matrix4().makeRotationY(a)).translate(tank[0], 0, tank[1]));
  }
  for (let k = 0; k < 7; k++) add('rust', new T.TorusGeometry(1.79, 0.018, 6, 60).rotateX(Math.PI / 2).translate(tank[0], TOP + 3.72 + k * 0.42, tank[1]), false);
  add('timber', new T.ConeGeometry(2.05, 1.25, 40).translate(tank[0], TOP + 7.12, tank[1]));
  rod('rust', [tank[0] + 0.5, TOP, tank[1]], [tank[0] + 0.5, TOP + 3.4, tank[1]], 0.1);
  // Glazed lantern over the old trading hall.
  const hall = [-width * 0.2, depth - 6], hw = 3.4, hd = 2;
  box('brick', hall[0], TOP + 0.3, hall[1], hw * 2, 0.6, hd * 2);
  for (const s of [-1, 1]) {
    const rake = new T.Matrix4().makeRotationX(s * 0.98).setPosition(hall[0], TOP + 1.22, hall[1] + s * hd * 0.5), keep = facade;
    facade = rake;
    const g = new T.PlaneGeometry(hw * 2, 2.36).rotateX(-Math.PI / 2).toNonIndexed();
    parts.lit1.push(g.applyMatrix4(facade));
    for (let k = 0; k <= 12; k++) box('sash', -hw + (k / 12) * hw * 2, 0.03, 0, 0.045, 0.07, 2.4);
    for (const z of [-0.8, 0, 0.8]) box('sash', 0, 0.03, z, hw * 2, 0.05, 0.04);
    facade = keep;
  }
  rod('iron', [hall[0] - hw, TOP + 1.86, hall[1]], [hall[0] + hw, TOP + 1.86, hall[1]], 0.06);
  for (const [x, z, h] of [[width * 0.06, depth - 2, 1.4], [-width * 0.42, depth - 3, 1.9], [width * 0.42, 5, 1.1], [-width * 0.4, 7, 0.9]]) {
    rod('rust', [x, TOP, z], [x, TOP + h, z], 0.12, 16);
    add('rust', new T.ConeGeometry(0.24, 0.2, 16).translate(x, TOP + h + 0.18, z), false);
  }
  for (const x of [-width * 0.05, width * 0.42]) {
    slab('brick', x, TOP + 1.1, depth - 1, 1.5, 2.2, 0.9);
    slab('stone', x, TOP + 2.25, depth - 1, 1.72, 0.18, 1.1);
    for (const s of [-0.4, 0, 0.4]) add('rust', new T.CylinderGeometry(0.13, 0.16, 0.5, 14).translate(x + s, TOP + 2.55, depth - 1), false);
  }
  // The marksman's nest: sandbags, bedroll, crates and a lantern.
  const nest = [ladder + 5.4, 1.55];
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < 5 - (row === 2 ? 1 : 0); k++) for (const side of [0, 1]) {
      if (side && k > 2) continue;
      const g = new T.SphereGeometry(1, 18, 12).scale(0.32, 0.115, 0.19);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) * (1 - 0.35 * (Math.abs(x) / 0.32) ** 6) + 0.008 * Math.sin(x * 40 + row + k)); }
      g.computeVertexNormals();
      const u = (k - 2) * 0.57 + (row % 2) * 0.28;
      add('canvas', side ? g.rotateY(Math.PI / 2 + 0.06 * k).translate(nest[0] + 1.6, TOP + 0.11 + row * 0.2, nest[1] + 0.5 + k * 0.57 + (row % 2) * 0.2) : g.rotateY(Math.sin(k * 5 + row) * 0.08).translate(nest[0] + u, TOP + 0.11 + row * 0.2, nest[1] - 0.62), false);
    }
  add('canvas', new T.CylinderGeometry(0.17, 0.17, 0.72, 20).rotateZ(Math.PI / 2).translate(nest[0] - 0.4, TOP + 0.18, nest[1] + 1.8), false);
  slab('timber', nest[0] + 0.85, TOP + 0.25, nest[1] + 1.7, 0.7, 0.5, 0.45);
  slab('iron', nest[0] + 0.8, TOP + 0.6, nest[1] + 1.7, 0.36, 0.2, 0.2);
  for (const [k, l] of [[-1.6, 0.1], [-1.6, 2.6], [1.9, 2.6], [1.9, 0.1]]) rod('timber', [nest[0] + k, TOP, nest[1] + l], [nest[0] + k, TOP + 2.35 - l * 0.12, nest[1] + l], 0.035, 8);

  for (const [k, list] of Object.entries(parts)) {
    if (!list.length) continue;
    const mesh = new T.Mesh(mergeGeometries(list), skins[k]);
    mesh.layers.set(1);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    for (const g of list) g.dispose();
  }
  // Raised letters over the door, lit through an emissive map.
  const lettering = (glow) => canvasMap(2048, 160, (c) => {
    c.fillStyle = glow ? '#000' : '#141b19';
    c.fillRect(0, 0, 2048, 160);
    if (!glow) { c.strokeStyle = '#8b7a55'; c.lineWidth = 6; c.strokeRect(12, 12, 2024, 136); }
    c.fillStyle = glow ? '#ffd9a0' : '#e8d9b4';
    c.font = '600 92px Georgia, serif';
    c.textAlign = 'center';
    c.letterSpacing = '26px';
    c.fillText('HARBOR EXCHANGE', 1024, 112);
  });
  const sign = new T.Mesh(new T.BoxGeometry(9.4, 0.74, 0.12), new T.MeshStandardMaterial({ map: lettering(false), emissiveMap: lettering(true), emissive: 0xffffff, emissiveIntensity: 1.5, roughness: 0.4, metalness: 0.3 }));
  sign.position.set(0, GROUND - 0.68, -0.36);
  sign.layers.set(1);
  group.add(sign);
  for (const [x, z, y, make] of [[0, -1.9, 3.5, 'storefront'], [ladder, -1.7, 3.6, 'storefront'], [nest[0] + 0.7, nest[1] + 0.9, TOP + 1.7, 'nest']]) {
    const light = lightingFixtures[make]();
    light.position.copy(world(x, y, z));
    lights.fixture(light);
  }
  // Two long banners hang between the upper windows; a tarp roofs the nest.
  const crest = (g) => {
    g.fillStyle = '#b49a5a';
    g.fillRect(16, 0, 6, 512);
    g.fillRect(234, 0, 6, 512);
    g.font = '600 150px Georgia, serif';
    g.textAlign = 'center';
    g.fillText('H', 128, 210);
    g.fillRect(58, 240, 140, 5);
    g.font = '600 54px Georgia, serif';
    g.fillText('1887', 128, 304);
  };
  for (const s of [-1, 1]) {
    const x = s * width * 0.1, high = TOP - 1.1;
    fabric.sheet({ width: 1.3, height: 5.4, cols: 7, rows: 20, tint: '#7a1d1a', art: crest, reach: 90, anchor: (u, v, out) => out.copy(world(x + (u - 0.5) * 1.3, high - v * 5.4, -0.55)), pinned: (i, j, n) => j === 0 });
  }
  fabric.sheet({ width: 3.7, height: 2.9, cols: 12, rows: 10, tint: '#3c4030', reach: 45, anchor: (u, v, out) => out.copy(world(nest[0] - 1.65 + u * 3.6, TOP + 2.35 - v * 0.3, nest[1] + 0.05 + v * 2.6)), pinned: (i, j, n, m) => (i === 0 || i === n) && (j === 0 || j === m) });

  const base = world(ladder, 0, off - 0.42),
    top = world(ladder, TOP, 1.25),
    marksman = world(nest[0], TOP, nest[1] + 0.35);
  const a = world(-width / 2 + 0.75, 0, 0.75),
    b = world(width / 2 - 0.75, 0, depth - 8.6);
  return {
    base,
    top,
    marksman,
    door: world(0, 0, -0.35),
    // Climb straight up, step over the parapet, then stand on the deck.
    path: [base, base.clone().setY(FLOOR + TOP + 0.75), world(ladder, TOP + 0.9, 0.3), top],
    x0: Math.min(a.x, b.x),
    x1: Math.max(a.x, b.x),
    z0: Math.min(a.z, b.z),
    z1: Math.max(a.z, b.z),
  };
}
