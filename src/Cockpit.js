import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasMap } from './world.js';
import { rounded } from './highway/Lorries.js';

// Full interiors for the three cars that can be driven on the highway. The
// scans carry only a rough cabin, so its dashboard, wheel, console and seats are
// cut out and modelled ones take their place; roof lining, pillars and floor stay.
// Everything is in car-local metres: x right, y up, nose at -z.
const { clamp, lerp, smoothstep } = T.MathUtils, PI = Math.PI;
const V = (x, y, z) => new T.Vector3(x, y, z);
export const furnished = ['Audi', 'Audi R8', 'Lamborghini'];

const looks = {
  Audi: {
    dash: { y: 0, z: 0, half: 0.695, deep: 0.93, round: 1 }, wheel: { at: [-0.365, 0.875, -0.33], r: 0.178, tilt: 0.42 },
    seat: { x: 0.355, y: 0.42, z: 0.09, h: 0.66, w: 0.5, lean: 0.27, head: true }, door: { x: 0.705, y0: 0.42, y1: 0.94, z0: -0.66, z1: 0.44 }, console: { y: 0.63, z0: -0.56, z1: 0.4 },
    floor: 0.33, vents: [[-0.6, 0.895], [-0.075, 0.895], [0.075, 0.895], [0.6, 0.895]], screen: [0, 1.03, -0.62, 0.23, 0.115], redline: 7, top: 180, font: 'Audi',
    out: [[-0.69, 0.44, -1.05, 0.69, 0.94, -0.19], [-0.57, 0.93, -1.05, 0.57, 1.075, -0.19], [-0.62, 0.34, -0.32, 0.62, 1.07, 0.52], [-0.52, 1.06, 0.3, 0.52, 1.28, 0.55], [-0.12, 0.34, -0.6, 0.12, 0.75, 0.55]],
  },
  'Audi R8': {
    dash: { y: -0.125, z: -0.13, half: 0.715, deep: 1.05, round: 1 }, wheel: { at: [-0.385, 0.742, -0.39], r: 0.176, tilt: 0.38 },
    seat: { x: 0.385, y: 0.27, z: 0.02, h: 0.62, w: 0.5, lean: 0.36 }, door: { x: 0.73, y0: 0.36, y1: 0.815, z0: -0.74, z1: 0.46 }, console: { y: 0.5, z0: -0.7, z1: 0.36 },
    floor: 0.2, vents: [[-0.63, 0.765], [-0.09, 0.765], [0.09, 0.765], [0.63, 0.765]], screen: [0.02, 0.69, -0.632, 0.2, 0.11], redline: 8.5, top: 220, font: 'R8',
    out: [[-0.72, 0.3, -1.12, 0.72, 0.86, -0.3], [-0.6, 0.85, -1.12, 0.6, 0.98, -0.3], [-0.72, 0.14, -0.62, 0.72, 0.86, 0.55], [-0.62, 0.85, 0.02, 0.62, 1.07, 0.55], [-0.2, 0.96, -0.62, 0.2, 0.985, -0.45]],
  },
  Lamborghini: {
    dash: { y: -0.135, z: -0.02, half: 0.665, deep: 0.9, round: 0 }, wheel: { at: [-0.365, 0.735, -0.31], r: 0.174, tilt: 0.4 },
    seat: { x: 0.375, y: 0.25, z: 0.03, h: 0.62, w: 0.49, lean: 0.38 }, door: { x: 0.675, y0: 0.33, y1: 0.8, z0: -0.62, z1: 0.36 }, console: { y: 0.5, z0: -0.56, z1: 0.36 },
    floor: 0.215, vents: [[-0.57, 0.752], [-0.1, 0.752], [0.1, 0.752], [0.57, 0.752]], screen: [0, 0.62, -0.565, 0.2, 0.125], redline: 8.5, top: 220, font: 'L',
    out: [[-0.67, 0.3, -1.0, 0.67, 0.85, -0.2], [-0.56, 0.84, -1.0, 0.56, 0.955, -0.2], [-0.645, 0.225, -0.62, 0.645, 0.85, 0.56], [-0.6, 0.84, 0.12, 0.6, 1.05, 0.5]],
  },
};

const grain = (size, cells, contrast) => canvasMap(size, size, (c) => {
  // Leather pores: the gaps between scattered cells.
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, points = Array.from({ length: cells * cells }, (_, i) => [(i % cells) + rnd(), Math.floor(i / cells) + rnd()]), image = c.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * cells, v = (y / size) * cells;
    let a = 9, b = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = Math.floor(u) + i, cy = Math.floor(v) + j, mx = (cx + cells) % cells, my = (cy + cells) % cells, q = points[mx + my * cells], d = Math.hypot(u - q[0] - cx + mx, v - q[1] - cy + my);
      if (d < a) (b = a), (a = d);
      else if (d < b) b = d;
    }
    const k = Math.min(255, 255 * (b - a) * contrast);
    image.data.set([k, k, k, 255], (x + y * size) * 4);
  }
  c.putImageData(image, 0, 0);
});
let hide, weave;

export function cockpit(name) {
  const L = looks[name], D = L.dash, root = new T.Group(), batches = new Map(), doors = new T.Group(), wheel = new T.Group();
  root.name = 'Cockpit';
  root.add(doors, wheel);
  hide ??= grain(256, 22, 2.2);
  weave ??= grain(128, 26, 1.5);
  // Light strips are lines; each material works out for itself how much of their
  // glow reaches it, so a whole cabin of ambient light costs no lamps.
  const door = L.door, lines = [
    [V(-D.half, 0.863 + D.y, -0.49 + D.z), V(D.half, 0.863 + D.y, -0.49 + D.z)],
    [V(-door.x + 0.03, door.y1 - 0.13, door.z0 + 0.05), V(-door.x + 0.03, door.y1 - 0.13, door.z1 - 0.1)],
    [V(door.x - 0.03, door.y1 - 0.13, door.z0 + 0.05), V(door.x - 0.03, door.y1 - 0.13, door.z1 - 0.1)],
    [V(-0.52, L.floor + 0.24, -0.6 + D.z), V(-0.24, L.floor + 0.24, -0.6 + D.z)],
    [V(0.24, L.floor + 0.24, -0.6 + D.z), V(0.52, L.floor + 0.24, -0.6 + D.z)],
    [V(-0.13, L.console.y - 0.06, L.console.z0 + 0.1), V(-0.13, L.console.y - 0.06, L.console.z1)],
    [V(0.13, L.console.y - 0.06, L.console.z0 + 0.1), V(0.13, L.console.y - 0.06, L.console.z1)],
  ];
  const shared = { glowColor: { value: new T.Color() }, glowA: { value: lines.map((l) => l[0]) }, glowB: { value: lines.map((l) => l[1]) }, carFrame: { value: new T.Matrix4() }, lift: { value: 0.05 } };
  const lit = (m) => {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar;uniform mat4 carFrame;').replace('#include <project_vertex>', '#include <project_vertex>\nvCar=(carFrame*modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vCar;uniform vec3 glowColor,glowA[${lines.length}],glowB[${lines.length}];uniform mat4 carFrame;uniform float lift;`)
        .replace('#include <opaque_fragment>', `
        vec3 nCar=normalize((carFrame*vec4(inverseTransformDirection(normal,viewMatrix),0.)).xyz);
        float glow=0.;
        for(int i=0;i<${lines.length};i++){
          vec3 ab=glowB[i]-glowA[i],to=glowA[i]+ab*clamp(dot(vCar-glowA[i],ab)/dot(ab,ab),0.,1.)-vCar;
          float d2=dot(to,to);
          glow+=(.35+.65*max(0.,dot(nCar,to)/sqrt(d2+1e-5)))*.011/(d2+.012);
        }
        // The cabin is never quite black: a little of the day comes through the roof.
        outgoingLight+=diffuseColor.rgb*(glowColor*min(glow,2.5)*2.1+lift*(.6+.4*nCar.y));
        outgoingLight+=glowColor*min(glow,1.5)*.03;
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'cockpit' + lines.length;
    return m;
  };
  const std = (color, roughness, metalness = 0, extra = {}) => lit(new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide, ...extra }));
  const m = {
    dash: std(0x1a1a1c, 0.62, 0, { bumpMap: hide, bumpScale: 0.6 }), seat: std(0x232326, 0.55, 0, { bumpMap: hide, bumpScale: 0.6 }), insert: std(0x1c1c1f, 0.9, 0, { bumpMap: weave, bumpScale: 0.9 }),
    plastic: std(0x101113, 0.6, 0, { bumpMap: weave, bumpScale: 0.35 }), gloss: std(0x07080a, 0.1, 0.25), alloy: std(0x9a9ea3, 0.3, 0.9), dark: std(0x030304, 0.9), carpet: std(0x0f0f11, 1, 0, { bumpMap: weave, bumpScale: 2 }),
    thread: std(0xb9bcc0, 0.8), belt: std(0x151517, 0.75, 0, { bumpMap: weave, bumpScale: 0.5 }), red: std(0xa01210, 0.35),
    strip: new T.MeshBasicMaterial({ color: 0xffffff }), icons: new T.MeshBasicMaterial({ color: 0xc8ccd2 }),
  };
  const add = (material, g, parent = root) => {
    g = g.index ? g : mergeVertices(g);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    const { position: P, normal: N } = g.attributes, uv = new Float32Array(P.count * 2);
    for (let i = 0; i < P.count; i++) {
      const x = Math.abs(N.getX(i)), y = Math.abs(N.getY(i)), z = Math.abs(N.getZ(i));
      uv[i * 2] = (x > y && x > z ? P.getZ(i) : P.getX(i)) * 14;
      uv[i * 2 + 1] = (y > x && y > z ? P.getZ(i) : P.getY(i)) * 14;
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    if (!batches.has(parent)) batches.set(parent, new Map());
    const list = batches.get(parent);
    list.has(material) || list.set(material, []);
    list.get(material).push(g);
  };
  const box = (mat, x, y, z, w, h, d, r = 0.006, parent) => add(mat, rounded(w, h, d, Math.min(r, w * 0.45, h * 0.45, d * 0.45)).translate(x, y, z), parent);
  const tube = (mat, points, r, parent, n = 8, steps = 40) => add(mat, new T.TubeGeometry(new T.CatmullRomCurve3(points), steps, r, n), parent);
  const smooth = (g) => {
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
    g = mergeVertices(g, 1e-5);
    g.computeVertexNormals();
    return g;
  };
  // Stitches along a curve, sitting on whatever it follows.
  const stitch = (points, gap = 0.009, parent) => {
    const c = new T.CatmullRomCurve3(points), n = Math.round(c.getLength() / gap), up = V(0, 1, 0), q = new T.Quaternion();
    for (let i = 0; i < n; i++) {
      const p = c.getPointAt((i + 0.5) / n);
      q.setFromUnitVectors(up, c.getTangentAt((i + 0.5) / n));
      add(m.thread, new T.CylinderGeometry(0.0011, 0.0011, gap * 0.66, 4, 1, true).applyQuaternion(q).translate(p.x, p.y, p.z), parent);
    }
  };

  // --- Dashboard: one section swept across the car, hooded over the instruments ---
  const section = new T.CatmullRomCurve3([[0.9, -D.deep - 0.07], [0.965, -D.deep], [0.992, -0.82], [0.998, -0.7], [0.993, -0.6], [0.978, -0.535], [0.955, -0.5], [0.925, -0.492], [0.89, -0.495], [0.87, -0.51], [0.85, -0.515], [0.8, -0.505], [0.75, -0.515], [0.7, -0.55], [0.65, -0.62], [0.6, -0.74]].map(([y, z]) => V(0, y, z)), false, 'centripetal');
  const wx = L.wheel.at[0], q = V(0, 0, 0);
  const dashAt = (x, t, out = 0) => {
    section.getPointAt(t, q);
    const d = Math.abs(x - wx), into = smoothstep(0.19 - d, 0, 0.028), face = smoothstep(q.z, -0.6, -0.5) * smoothstep(q.y, 0.8, 0.85) * smoothstep(0.985 - q.y, 0, 0.02), e = x / D.half;
    let y = q.y - 0.02 * e ** 4, z = q.z - into * face * 0.135 + 0.03 * e * e;
    y += 0.036 * smoothstep(0.215 - d, 0, 0.075) * smoothstep(q.z, -0.8, -0.66) * smoothstep(q.y, 0.95, 0.975);
    // The Audis dip in the middle; the Lamborghini has hard shoulders instead.
    if (D.round) y -= 0.012 * Math.exp(-((x / 0.1) ** 2)) * smoothstep(q.z, -0.75, -0.6);
    else z += 0.02 * (Math.abs(((x * 9 + 10.5) % 1) - 0.5) - 0.25) * smoothstep(0.84 - q.y, 0, 0.05), (y += 0.012 * smoothstep(Math.abs(x), 0.09, 0.12) * smoothstep(q.y, 0.95, 0.98));
    return V(x, y + D.y + out * smoothstep(q.y, 0.94, 0.98), z + D.z + out);
  };
  const NX = 124, NY = 78, p = [], idx = [];
  for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) {
    p.push(...dashAt(lerp(-D.half, D.half, i / NX), j / NY));
    if (i < NX && j < NY) {
      const a = i * (NY + 1) + j, b = a + NY + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const skin = new T.BufferGeometry();
  skin.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  skin.setIndex(idx);
  skin.computeVertexNormals();
  add(m.dash, skin);
  const along = (x0, x1, t, out = 0.0015, n = 24) => Array.from({ length: n + 1 }, (_, i) => dashAt(lerp(x0, x1, i / n), t, out));
  const tAt = (y) => { let best = 0, near = 9; for (let i = 45; i < 100; i++) { const d = Math.abs(section.getPointAt(i / 100).y - y); if (d < near) (near = d), (best = i / 100); } return best; };
  const lip = tAt(0.972), band = tAt(0.863);
  for (const [a, b] of [[-D.half + 0.02, wx - 0.2], [wx + 0.2, D.half - 0.02]]) {
    stitch(along(a, b, lip - 0.012));
    stitch(along(a, b, lip - 0.022));
    tube(m.strip, along(a, b, band, 0.004), 0.0021, root, 6, 60);
    tube(m.alloy, along(a, b, band + 0.012, 0.001), 0.0034, root, 8, 60);
  }
  // Trim inlay with the glovebox below it.
  const inlay = along(wx + 0.52, D.half - 0.05, band + 0.045, 0.001, 12), mid = inlay[6];
  box(m.gloss, mid.x, mid.y, mid.z + 0.001, 0.5, 0.034, 0.012, 0.004);
  for (const y of [0.835, 0.7]) box(m.dark, 0.4, y + D.y, dashAt(0.4, tAt(y)).z + 0.001, 0.46, 0.0025, 0.008, 0.001);
  box(m.alloy, 0.4, 0.812 + D.y, dashAt(0.4, tAt(0.812)).z + 0.004, 0.07, 0.013, 0.012, 0.005);

  // --- Vents ---------------------------------------------------------------------
  for (const [x, y] of L.vents) {
    const z = dashAt(x, tAt(y - D.y)).z, sides = D.round ? 56 : 6;
    const at = (g) => g.rotateX(-0.06).translate(x, y, z);
    const ring = (r, t, dz, mat) => add(mat, at((D.round ? new T.TorusGeometry(r, t, 14, sides) : new T.TorusGeometry(r, t, 8, 6)).translate(0, 0, dz)));
    ring(0.041, 0.0042, 0.008, m.alloy);
    ring(0.0355, 0.004, 0.006, m.gloss);
    ring(0.0455, 0.0011, 0.007, m.strip);
    add(m.dark, at(new T.CylinderGeometry(0.036, 0.036, 0.004, sides).rotateX(PI / 2).rotateZ(D.round ? 0 : PI / 6 + PI / 3)));
    for (let i = -3; i <= 3; i++) add(m.plastic, at(rounded(2 * Math.sqrt(0.033 ** 2 - (i * 0.0092) ** 2), 0.0016, 0.012, 0.0007).rotateX(0.35).translate(0, i * 0.0092, 0.005)));
    for (const i of [-1, 0, 1]) add(m.plastic, at(rounded(0.0016, 0.056 - Math.abs(i) * 0.014, 0.006, 0.0007).translate(i * 0.015, 0, 0.001)));
    add(m.alloy, at(new T.CylinderGeometry(0.0075, 0.0085, 0.01, 28).rotateX(PI / 2).translate(0, 0, 0.012)));
  }

  // --- Screens -------------------------------------------------------------------
  const panel = (w, h) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    return { c: c.getContext('2d'), w, h, map, m: new T.MeshBasicMaterial({ map, toneMapped: true }) };
  };
  const cluster = panel(768, 320), display = panel(640, 360);
  const show = (s, w, h, at, tilt, frame = 0.007) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), s.m);
    mesh.position.copy(at);
    mesh.rotation.x = tilt;
    mesh.layers.set(1);
    root.add(mesh);
    add(m.gloss, rounded(w + frame * 2, h + frame * 2, 0.012, 0.005).translate(0, 0, -0.0075).rotateX(tilt).translate(at.x, at.y, at.z));
  };
  show(cluster, 0.285, 0.118, V(wx, 0.925 + D.y, -0.592 + D.z), -0.2, 0.01);
  const [sx, sy, sz, sw, sh] = L.screen;
  show(display, sw, sh, V(sx, sy, sz), name === 'Audi' ? -0.12 : -0.2);
  if (name === 'Audi') box(m.plastic, sx, sy - sh / 2 - 0.02, sz - 0.02, 0.09, 0.05, 0.03, 0.01);

  // --- Climate and switch panel on the centre stack --------------------------------
  const cy = L.console.y, stackY = lerp(cy + 0.05, 0.8 + D.y, 0.35), stackZ = -0.56 + D.z;
  const stack = (g) => g.rotateX(-0.42).translate(0, stackY, stackZ);
  if (name === 'Audi') {
    add(m.gloss, stack(rounded(0.2, 0.085, 0.02, 0.008)));
    for (const s of [-1, 1]) {
      add(m.alloy, stack(new T.CylinderGeometry(0.019, 0.021, 0.022, 48).rotateX(PI / 2).translate(s * 0.066, 0.008, 0.018)));
      add(m.strip, stack(new T.TorusGeometry(0.0235, 0.0009, 6, 48).translate(s * 0.066, 0.008, 0.011)));
      for (let i = 0; i < 24; i++) { const a = (i / 24) * PI * 2; add(m.plastic, stack(rounded(0.0018, 0.0018, 0.018, 0.0006).translate(s * 0.066 + Math.cos(a) * 0.0203, 0.008 + Math.sin(a) * 0.0203, 0.018))); }
    }
    for (let i = 0; i < 5; i++) {
      add(m.plastic, stack(rounded(0.022, 0.012, 0.012, 0.003).translate((i - 2) * 0.026, -0.029, 0.01)));
      add(m.icons, stack(rounded(0.007, 0.0014, 0.001, 0.0004).translate((i - 2) * 0.026, -0.029, 0.0166)));
    }
  } else {
    // A row of toggles, each between its guards.
    const n = name === 'Lamborghini' ? 9 : 7;
    add(m.gloss, stack(rounded(0.21, 0.05, 0.018, 0.006).translate(0, -0.012, 0)));
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.0215;
      add(i === (n - 1) / 2 ? m.red : m.alloy, stack(rounded(0.012, 0.028, 0.01, 0.004).rotateX(0.3).translate(x, -0.012, 0.014)));
      add(m.icons, stack(rounded(0.005, 0.0013, 0.001, 0.0004).translate(x, 0.008, 0.0095)));
      if (i) add(m.alloy, stack(rounded(0.0016, 0.034, 0.018, 0.0007).translate(x - 0.0107, -0.012, 0.014)));
    }
  }

  // --- Console between the seats ----------------------------------------------------
  const { z0, z1 } = L.console, len = z1 - z0, hump = rounded(0.23, cy - L.floor, len, 0.022, 14, 6, 40);
  for (let i = 0, P = hump.attributes.position; i < P.count; i++) {
    const up = smoothstep(P.getY(i), -0.02, (cy - L.floor) / 2), front = clamp((-P.getZ(i) - len * 0.2) / (len * 0.3), 0, 1);
    P.setY(i, P.getY(i) + up * front * front * 0.075);
    P.setX(i, P.getX(i) * (1 - 0.12 * up));
  }
  add(m.dash, smooth(hump.translate(0, (cy + L.floor) / 2, (z0 + z1) / 2)));
  for (const s of [-1, 1]) {
    const edge = [V(s * 0.093, cy + 0.003, z1 - 0.03), V(s * 0.093, cy + 0.003, z0 + len * 0.55), V(s * 0.093, cy + 0.017, z0 + len * 0.22)];
    stitch(edge);
    tube(m.strip, [V(s * 0.1135, cy - 0.045, z1 - 0.05), V(s * 0.1135, cy - 0.045, z0 + len * 0.45), V(s * 0.1125, cy - 0.032, z0 + 0.1)], 0.0019, root, 6);
  }
  const gz = z0 + len * 0.42;
  box(m.gloss, 0, cy + 0.002, gz + 0.03, 0.15, 0.012, 0.3, 0.006);
  if (name === 'Audi R8') {
    // The open gate, with its seven slots.
    box(m.alloy, 0, cy + 0.009, gz, 0.088, 0.006, 0.108, 0.003);
    for (const x of [-0.024, 0, 0.024]) box(m.dark, x, cy + 0.0115, gz, 0.0085, 0.003, 0.082, 0.001);
    box(m.dark, 0, cy + 0.0116, gz, 0.056, 0.003, 0.0085, 0.001);
    tube(m.alloy, [V(0, cy, gz), V(0.002, cy + 0.05, gz + 0.004), V(0.003, cy + 0.088, gz + 0.008)], 0.0062, root, 20, 16);
    add(m.alloy, new T.SphereGeometry(0.0235, 40, 28).scale(1, 0.94, 1).translate(0.003, cy + 0.104, gz + 0.009));
    add(m.gloss, new T.CylinderGeometry(0.0135, 0.0135, 0.003, 36).translate(0.003, cy + 0.1262, gz + 0.009));
  } else if (name === 'Audi') {
    // Gaitered lever.
    const boot = new T.CylinderGeometry(0.014, 0.047, 0.055, 40, 14, true), P = boot.attributes.position;
    for (let i = 0; i < P.count; i++) { const k = 1 + 0.06 * Math.sin(P.getY(i) * 520); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); }
    boot.computeVertexNormals();
    add(m.seat, boot.translate(0, cy + 0.034, gz));
    add(m.alloy, new T.TorusGeometry(0.047, 0.003, 10, 48).rotateX(PI / 2).translate(0, cy + 0.009, gz));
    add(m.alloy, new T.CylinderGeometry(0.0115, 0.0085, 0.028, 32).translate(0, cy + 0.07, gz));
    add(m.dash, smooth(rounded(0.042, 0.05, 0.05, 0.02, 3, 3, 3)).translate(0, cy + 0.104, gz));
    add(m.alloy, new T.CylinderGeometry(0.012, 0.012, 0.004, 32).translate(0, cy + 0.129, gz));
  } else {
    // Start button under its red flap, and the reverse and park keys.
    box(m.alloy, 0, cy + 0.01, gz - 0.02, 0.066, 0.008, 0.07, 0.004);
    add(m.red, rounded(0.04, 0.007, 0.05, 0.003).rotateX(-0.75).translate(0, cy + 0.032, gz - 0.028));
    add(m.red, new T.CylinderGeometry(0.0135, 0.0135, 0.008, 36).translate(0, cy + 0.0155, gz - 0.008));
    for (const [x, z] of [[-0.045, 0.06], [0, 0.06], [0.045, 0.06], [-0.022, 0.1], [0.022, 0.1]]) box(m.plastic, x, cy + 0.0105, gz + z, 0.034, 0.012, 0.03, 0.004), box(m.icons, x, cy + 0.0168, gz + z, 0.009, 0.001, 0.0018, 0.0004);
  }
  // Rotary controller, cupholder and armrest.
  if (name !== 'Lamborghini') {
    add(m.alloy, new T.CylinderGeometry(0.0205, 0.0225, 0.018, 56).translate(0, cy + 0.016, gz + 0.105));
    add(m.gloss, new T.CylinderGeometry(0.0165, 0.0165, 0.002, 48).translate(0, cy + 0.0262, gz + 0.105));
    add(m.strip, new T.TorusGeometry(0.0245, 0.001, 6, 48).rotateX(PI / 2).translate(0, cy + 0.0085, gz + 0.105));
  }
  const rest = smooth(rounded(0.15, 0.05, 0.2, 0.02, 10, 3, 14));
  add(m.seat, rest.translate(0, cy + 0.024, z1 - 0.12));
  for (const s of [-1, 1]) stitch([V(s * 0.058, cy + 0.0495, z1 - 0.205), V(s * 0.058, cy + 0.0495, z1 - 0.035)]);

  // --- Seats -------------------------------------------------------------------------
  // A cushion with side bolsters, a sunk centre panel and pleats across it. Built
  // facing up; the same shape stood on end is the backrest.
  const S = L.seat;
  const pad = (w, h, d, { bolster, taper = 0, thigh = 0, head = 0 }) => {
    const outer = rounded(w, h, d, Math.min(0.04, h * 0.42), 34, 2, 42), P = outer.attributes.position, centre = [], ci = [];
    const top = (x, z) => {
      const a = Math.abs(x) / (w / 2), v = z / d, groove = Math.exp(-(((a - 0.6) / 0.028) ** 2));
      return bolster * smoothstep(a, 0.56, 0.86) * (1 - 0.5 * smoothstep(a, 0.9, 1)) * (1 - 0.55 * smoothstep(-v, 0.1, 0.5)) - 0.009 * groove + 0.012 * Math.cos(v * PI) + thigh * smoothstep(-v, 0.2, 0.5) + head * smoothstep(-v, 0.32, 0.5);
    };
    const narrow = (z) => 1 - taper * smoothstep(-z / d, 0.05, 0.5);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), up = smoothstep(P.getY(i), 0, h / 2);
      P.setXYZ(i, x * narrow(z), P.getY(i) + up * top(x, z), z);
    }
    // Insert panel, one shade rougher, quilted.
    const nx = 28, nz = D.round ? 78 : 64, wide = w * 0.285;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const x = lerp(-wide, wide, i / nx), z = lerp(-d * 0.42, d * 0.44, j / nz), e = Math.min(1, Math.min(i, nx - i) / 3, Math.min(j, nz - j) / 3);
      const lineA = D.round ? Math.abs(((z / 0.048) % 1 + 1.5) % 1 - 0.5) * 0.048 : Math.min(Math.abs((((x + z * 0.6) / 0.05) % 1 + 1.5) % 1 - 0.5), Math.abs((((x - z * 0.6) / 0.05) % 1 + 1.5) % 1 - 0.5)) * 0.05;
      centre.push(x * narrow(z), h / 2 + top(x, z) - 0.003 + e * (0.0035 + 0.006 * (1 - Math.exp(-lineA * 170))), z);
      if (i < nx && j < nz) { const a = i * (nz + 1) + j, b = a + nz + 1; ci.push(a, a + 1, b, b, a + 1, b + 1); }
    }
    const insert = new T.BufferGeometry();
    insert.setAttribute('position', new T.Float32BufferAttribute(centre, 3));
    insert.setIndex(ci);
    insert.computeVertexNormals();
    const seams = [];
    for (const s of [-1, 1]) for (const a of [0.62, 0.9]) seams.push(Array.from({ length: 22 }, (_, i) => { const z = lerp(-d * 0.44, d * 0.45, i / 21), x = s * a * (w / 2); return V(x * narrow(z), h / 2 + top(x, z) + 0.0008, z); }));
    return { outer: smooth(outer), insert, seams };
  };
  const base = pad(S.w, 0.13, 0.52, { bolster: 0.052, thigh: 0.012 }), back = pad(S.w * 0.98, 0.11, S.h, { bolster: 0.075, taper: S.head ? 0.2 : 0.34, head: S.head ? 0 : 0.03 });
  for (const s of [-1, 1]) {
    const lay = new T.Matrix4().makeTranslation(s * S.x, S.y + 0.02, S.z - 0.09).multiply(new T.Matrix4().makeRotationX(0.13));
    const stand = new T.Matrix4().makeTranslation(s * S.x, S.y + 0.06, S.z + 0.19).multiply(new T.Matrix4().makeRotationX(-PI / 2 + S.lean)).multiply(new T.Matrix4().makeTranslation(0, 0, S.h / 2)).multiply(new T.Matrix4().makeRotationY(PI));
    for (const [part, mat] of [[base, lay], [back, stand]]) {
      add(m.seat, part.outer.clone().applyMatrix4(mat));
      add(m.insert, part.insert.clone().applyMatrix4(mat));
      for (const seam of part.seams) stitch(seam.map((v) => v.clone().applyMatrix4(mat)), 0.012);
    }
    const on = (g) => g.applyMatrix4(stand);
    // Shell, headrest, emblem, runners and switches.
    add(D.round ? m.plastic : m.gloss, on(smooth(rounded(S.w * 0.84, 0.035, S.h * 0.94, 0.016, 8, 2, 12))).clone().translate(0, 0, 0.055));
    if (S.head) {
      add(m.seat, on(smooth(rounded(0.25, 0.095, 0.17, 0.042, 12, 4, 10)).translate(0, 0.012, -S.h / 2 - 0.125)));
      for (const x of [-0.05, 0.05]) add(m.alloy, on(new T.CylinderGeometry(0.006, 0.006, 0.12, 20).rotateX(PI / 2).translate(x, 0, -S.h / 2 - 0.03)));
    } else for (const x of [-0.062, 0.062]) add(m.dark, on(rounded(0.075, 0.012, 0.04, 0.005).translate(x, 0.077, -S.h / 2 + 0.115)));
    box(m.plastic, s * S.x, S.y - 0.07, S.z - 0.08, S.w * 0.82, 0.07, 0.44, 0.02);
    for (const x of [-0.17, 0.17]) box(m.alloy, s * S.x + x, L.floor + 0.02, S.z - 0.06, 0.025, 0.02, 0.56, 0.005);
    box(m.alloy, s * (S.x + S.w * 0.47), S.y - 0.045, S.z - 0.02, 0.012, 0.014, 0.09, 0.005);
    // Belt from the pillar, and its buckle.
    const run = [V(s * (door.x - 0.05), S.y + S.h + 0.1, S.z + 0.42), V(s * (door.x - 0.055), S.y + S.h * 0.55, S.z + 0.4), V(s * (door.x - 0.05), S.y - 0.02, S.z + 0.3)], c = new T.CatmullRomCurve3(run);
    const strap = new T.PlaneGeometry(0.046, 1, 1, 24), SP = strap.attributes.position;
    for (let i = 0; i < SP.count; i++) { const q_ = c.getPointAt(clamp(0.5 - SP.getY(i), 0, 1)); SP.setXYZ(i, q_.x, q_.y, q_.z + SP.getX(i)); }
    strap.computeVertexNormals();
    add(m.belt, strap);
    box(m.plastic, s * 0.135, S.y + 0.03, S.z + 0.1, 0.022, 0.07, 0.035, 0.007);
    box(m.red, s * 0.135, S.y + 0.066, S.z + 0.1, 0.012, 0.004, 0.022, 0.0015);
  }

  // --- Door cards ----------------------------------------------------------------------
  const dl = door.z1 - door.z0, dm = (door.z0 + door.z1) / 2;
  for (const s of [-1, 1]) {
    const put = (mat, x, y, z, w, h, d, r) => box(mat, s * (door.x - x), y, z, w, h, d, r, doors);
    // The panel swells into an armrest.
    const g = rounded(0.03, door.y1 - door.y0, dl, 0.013, 1, 38, 34), P = g.attributes.position, H = door.y1 - door.y0;
    const swell = (y, z) => {
      const v = y / H + 0.5, u = z / dl + 0.5;
      return 0.052 * smoothstep(v, 0.42, 0.56) * (1 - smoothstep(v, 0.6, 0.7)) * smoothstep(u, 0.14, 0.4) * (1 - 0.6 * smoothstep(u, 0.86, 1)) + 0.02 * smoothstep(v, 0.78, 0.98) - 0.012 * Math.exp(-(((v - 0.73) / 0.04) ** 2)) + 0.018 * (1 - smoothstep(v, 0.06, 0.2));
    };
    for (let i = 0; i < P.count; i++) if (P.getX(i) * -s > 0) P.setX(i, P.getX(i) - s * swell(P.getY(i), P.getZ(i)));
    const at = (v, u, out = 0) => V(s * (door.x - 0.015 - swell((v - 0.5) * H, (u - 0.5) * dl) - out), door.y0 + v * H, door.z0 + u * dl);
    add(m.dash, smooth(g.translate(s * door.x, (door.y0 + door.y1) / 2, dm)), doors);
    const line = (v, a, b, out) => Array.from({ length: 20 }, (_, i) => at(v, lerp(a, b, i / 19), out));
    tube(m.strip, line(0.73, 0.04, 0.95, 0.002), 0.0021, doors, 6, 60);
    tube(m.alloy, line(0.775, 0.04, 0.95, 0.001), 0.0032, doors, 8, 60);
    stitch(line(0.9, 0.03, 0.97, 0.0008), 0.01, doors);
    stitch(line(0.64, 0.3, 0.92, 0.0008), 0.01, doors);
    // Pull, release, window switches, speaker and pocket.
    const h0 = at(0.67, 0.36, 0.012), h1 = at(0.67, 0.62, 0.012);
    tube(m.alloy, [at(0.67, 0.34), h0, V(h0.x - s * 0.012, h0.y, (h0.z + h1.z) / 2), h1, at(0.67, 0.64)], 0.0068, doors, 12, 40);
    const r = at(0.84, 0.24, 0.006);
    box(m.gloss, r.x, r.y, r.z, 0.012, 0.042, 0.11, 0.005, doors);
    tube(m.alloy, [V(r.x, r.y - 0.004, r.z - 0.042), V(r.x - s * 0.016, r.y, r.z - 0.01), V(r.x - s * 0.01, r.y + 0.003, r.z + 0.04)], 0.0052, doors, 12, 24);
    const sw = at(0.585, 0.4, -0.02);
    for (let i = 0; i < (s < 0 ? 4 : 1); i++) box(m.alloy, sw.x - s * (i % 2) * 0.018, sw.y + 0.021, sw.z + (i >> 1) * 0.034, 0.013, 0.007, 0.025, 0.003, doors);
    const sp = at(0.24, 0.24, 0.003);
    add(m.alloy, new T.TorusGeometry(0.068, 0.003, 10, 64).rotateY(PI / 2).translate(sp.x, sp.y + 0.01, sp.z), doors);
    add(m.dark, new T.CylinderGeometry(0.067, 0.067, 0.004, 48).rotateZ(PI / 2).translate(sp.x, sp.y + 0.01, sp.z), doors);
    for (let a = 1; a < 7; a++) for (let k = 0; k < a * 7; k++) { const t = (k / (a * 7)) * PI * 2; add(m.plastic, new T.SphereGeometry(0.0027, 5, 3).translate(sp.x - s * 0.002, sp.y + 0.01 + Math.sin(t) * a * 0.0102, sp.z + Math.cos(t) * a * 0.0102), doors); }
    const pk = at(0.16, 0.66, 0.01);
    box(m.plastic, pk.x, pk.y, pk.z, 0.035, 0.09, dl * 0.42, 0.014, doors);
    box(m.dark, pk.x, pk.y + 0.0445, pk.z, 0.02, 0.003, dl * 0.38, 0.001, doors);
  }

  // --- Floor, mats and pedals -------------------------------------------------------------
  box(m.carpet, 0, L.floor - 0.005, -0.12, door.x * 1.94, 0.02, 1.5 + D.z * -1, 0.008);
  const toe = rounded(door.x * 1.9, 0.42, 0.02, 0.008).rotateX(-0.7);
  add(m.carpet, toe.translate(0, L.floor + 0.15, -0.95 + D.z));
  for (const s of [-1, 1]) {
    box(m.belt, s * S.x, L.floor + 0.012, -0.48 + D.z, 0.4, 0.012, 0.46, 0.005);
    const e = 0.19, a = -0.7 + D.z, b = -0.26 + D.z, y = L.floor + 0.0195;
    stitch([V(s * S.x - e, y, a), V(s * S.x - e, y, b)], 0.013);
    stitch([V(s * S.x + e, y, a), V(s * S.x + e, y, b)], 0.013);
    stitch([V(s * S.x - e, y, b), V(s * S.x + e, y, b)], 0.013);
  }
  const pedals = name === 'Audi R8' ? [[-0.16, 0.05, 0.06], [-0.02, 0.055, 0.06], [0.1, 0.045, 0.12]] : [[-0.05, 0.085, 0.06], [0.09, 0.045, 0.12]];
  for (const [x, w, h] of pedals) {
    const turn = (g) => g.rotateX(-0.75).translate(wx + x, L.floor + 0.13, -0.72 + D.z);
    add(m.alloy, turn(rounded(w, h, 0.008, 0.0035)));
    for (let i = 0; i < 4; i++) for (const k of [-0.28, 0, 0.28]) add(m.dark, turn(new T.CylinderGeometry(0.0045, 0.0045, 0.004, 14).rotateX(PI / 2).translate(k * w, (i - 1.5) * h * 0.22, 0.005)));
    tube(m.plastic, [V(wx + x, L.floor + 0.13, -0.73 + D.z), V(wx + x, L.floor + 0.25, -0.79 + D.z), V(wx + x, L.floor + 0.36, -0.8 + D.z)], 0.007, root, 10, 14);
  }

  // --- Steering wheel, in its own turning frame ----------------------------------------------
  const R = L.wheel.r;
  wheel.position.set(...L.wheel.at);
  wheel.rotation.set(-L.wheel.tilt, 0, 0, 'XYZ');
  const rimAt = (a) => { const y = Math.sin(a) * R; return V(Math.cos(a) * R, y < -R * 0.8 ? lerp(y, -R * 0.8, 0.85) : y, 0); };
  const rim = (r, a0, a1, mat, steps = 150, n = 22, squash = 0.82) => {
    const closed = a1 - a0 > 6.2, c = new T.CatmullRomCurve3(Array.from({ length: 64 }, (_, i) => rimAt(lerp(a0, a1, i / (closed ? 64 : 63)))), closed);
    add(mat, new T.TubeGeometry(c, steps, r, n, closed).scale(1, 1, 1 / squash), wheel);
  };
  rim(0.0148, 0, PI * 2, m.dash);
  // Thicker, perforated grips at a quarter to three, and a marker at the top.
  for (const a of [0, PI]) rim(0.0162, a - 0.42, a + 0.42, m.insert, 40);
  rim(0.0153, PI / 2 - 0.045, PI / 2 + 0.045, name === 'Lamborghini' ? m.insert : m.red, 12);
  for (const [a0, a1] of [[0.5, PI / 2 - 0.1], [PI / 2 + 0.1, PI - 0.5], [PI + 0.5, PI * 2 - 0.5]]) stitch(Array.from({ length: 20 }, (_, i) => rimAt(lerp(a0, a1, i / 19)).multiplyScalar(0.918).setZ(0.0055)), 0.007, wheel);
  const extrude = (points, depth, bevel = 0.004) => new T.ExtrudeGeometry(new T.Shape(points.map((q_) => new T.Vector2(...q_))), { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 10 });
  for (const s of [-1, 1]) {
    add(m.gloss, extrude([[s * 0.045, 0.026], [s * (R - 0.012), 0.017], [s * (R - 0.012), -0.017], [s * 0.05, -0.034]], 0.01).translate(0, 0, -0.012), wheel);
    add(m.alloy, extrude([[s * 0.01, -0.045], [s * 0.034, -0.045], [s * 0.052, -R * 0.8 + 0.004], [s * 0.03, -R * 0.8 + 0.004]], 0.007, 0.003).translate(0, 0, -0.01), wheel);
    // Thumb wheel, keys and shift paddle.
    add(m.alloy, new T.CylinderGeometry(0.0085, 0.0085, 0.011, 32).rotateZ(PI / 2).translate(s * 0.092, 0.006, 0.004), wheel);
    for (let i = 0; i < 4; i++) box(m.plastic, s * (0.076 + (i % 2) * 0.034), i < 2 ? 0.0165 : -0.0135, 0.003, 0.019, 0.0095, 0.006, 0.002, wheel), box(m.icons, s * (0.076 + (i % 2) * 0.034), i < 2 ? 0.0165 : -0.0135, 0.0063, 0.006, 0.0012, 0.0008, 0.0003, wheel);
    add(m.alloy, extrude([[s * 0.075, 0.012], [s * 0.128, name === 'Lamborghini' ? 0.085 : 0.055], [s * 0.148, name === 'Lamborghini' ? 0.075 : 0.045], [s * 0.142, -0.045], [s * 0.08, -0.022]], 0.003, 0.002).translate(0, 0, -0.042), wheel);
  }
  if (name === 'Lamborghini') add(m.dash, smooth(rounded(0.115, 0.098, 0.04, 0.018, 10, 10, 3)).translate(0, -0.004, 0.004), wheel);
  else add(m.dash, smooth(new T.SphereGeometry(0.058, 56, 36).scale(1, 1, 0.42)).translate(0, -0.004, 0), wheel);
  stitch(Array.from({ length: 33 }, (_, i) => V(Math.cos((i / 32) * PI * 2) * 0.05, Math.sin((i / 32) * PI * 2) * 0.05 - 0.004, name === 'Lamborghini' ? 0.0243 : 0.0128)), 0.008, wheel);
  if (name === 'Lamborghini') add(m.alloy, extrude([[-0.013, 0.012], [0, 0.017], [0.013, 0.012], [0.011, -0.008], [0, -0.019], [-0.011, -0.008]], 0.002, 0.0015).translate(0, -0.003, 0.024), wheel);
  else for (let i = 0; i < 4; i++) add(m.alloy, new T.TorusGeometry(0.0085, 0.0014, 10, 36).translate((i - 1.5) * 0.0128, -0.004, 0.0246), wheel);
  // Column and stalks stay put.
  add(m.plastic, new T.CylinderGeometry(0.036, 0.05, 0.16, 40).rotateX(PI / 2 - L.wheel.tilt).translate(wx, L.wheel.at[1] - 0.035, L.wheel.at[2] - 0.1));
  for (const s of [-1, 1]) add(m.plastic, new T.CapsuleGeometry(0.0062, 0.09, 6, 16).rotateZ(PI / 2 - s * 0.2).rotateY(s * 0.2).translate(wx + s * 0.09, L.wheel.at[1] + 0.012, L.wheel.at[2] - 0.075));

  for (const [parent, list] of batches) for (const [mat, all] of list) {
    const mesh = new T.Mesh(mergeGeometries(all), mat);
    all.forEach((g) => g.dispose());
    mesh.layers.set(1);
    parent.add(mesh);
  }
  root.userData.triangles = 0;
  root.traverse((o) => o.isMesh && (root.userData.triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3));

  // --- Live instruments --------------------------------------------------------------------
  const glow = new T.Color(), css = () => (glow.getHex() ? '#' + glow.clone().lerp(new T.Color(0xffffff), 0.25).getHexString() : '#d8dce2');
  function instruments({ mph, rpm, gear, heading = 0 }) {
    const { c, w, h } = cluster, tint = css(), limit = L.redline + 1;
    c.fillStyle = '#04060a';
    c.fillRect(0, 0, w, h);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const dial = (x, y, r, value, count, each, red) => {
      const angle = (t) => PI * (0.75 + 1.5 * t);
      c.lineWidth = r * 0.07;
      c.strokeStyle = '#141a22';
      c.beginPath();
      c.arc(x, y, r, angle(0), angle(1));
      c.stroke();
      c.strokeStyle = value > red ? '#ff2a1c' : tint;
      c.beginPath();
      c.arc(x, y, r, angle(0), angle(clamp(value, 0.002, 1)));
      c.stroke();
      for (let i = 0; i <= count * 2; i++) {
        const t = i / (count * 2), a = angle(t), k = i % 2 ? 0.84 : 0.79;
        c.lineWidth = i % 2 ? 1.5 : 3;
        c.strokeStyle = t >= red ? '#ff3a2c' : '#dfe4ea';
        c.beginPath();
        c.moveTo(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k);
        c.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
        c.stroke();
        if (i % 2) continue;
        c.fillStyle = '#c9ced6';
        c.font = `300 ${Math.round(r * 0.14)}px Inter,Helvetica,sans-serif`;
        c.fillText((i / 2) * each, x + Math.cos(a) * r * 0.65, y + Math.sin(a) * r * 0.65);
      }
      c.strokeStyle = '#ff4030';
      c.lineWidth = 4;
      c.beginPath();
      const a = angle(clamp(value, 0, 1));
      c.moveTo(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45);
      c.lineTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95);
      c.stroke();
    };
    const say = (text, x, y, size, color = '#f4f6f8', weight = 300) => { c.fillStyle = color; c.font = `${weight} ${size}px Inter,Helvetica,sans-serif`; c.fillText(text, x, y); };
    const revs = clamp(rpm, 0, 1) * L.redline / limit;
    if (name === 'Lamborghini') {
      dial(w / 2, 172, 142, revs, limit, 1, L.redline / limit);
      say(gear, w / 2, 150, 84, '#ffffff', 400);
      say(Math.round(mph), w / 2, 222, 46);
      say('mph', w / 2, 256, 17, '#98a0aa');
      for (const [x, a, b] of [[112, 'OIL', 0.62], [656, 'WATER', 0.54]]) { say(a, x, 92, 17, '#98a0aa'); c.fillStyle = '#141a22'; c.fillRect(x - 60, 112, 120, 7); c.fillStyle = tint; c.fillRect(x - 60, 112, 120 * b, 7); }
      say('CORSA', 112, 210, 26, tint, 400);
      say('62°F', 656, 210, 26);
    } else {
      dial(150, 164, 128, revs, limit, 1, L.redline / limit);
      dial(w - 150, 164, 128, mph / L.top, L.top / 20, 20, 2);
      say(gear, 150, 168, 58, '#ffffff', 400);
      say('x1000', 150, 214, 15, '#98a0aa');
      say(Math.round(mph), w - 150, 164, 54, '#ffffff', 400);
      say('mph', w - 150, 206, 16, '#98a0aa');
      say('62°F', w / 2, 60, 22);
      c.fillStyle = tint;
      c.fillRect(w / 2 - 70, 92, 140, 1.5);
      say(name === 'Audi' ? 'S3' : 'V8', w / 2, 142, 52, '#ffffff', 300);
      say('Range 286 mi', w / 2, 212, 18, '#b8bfc8');
      c.fillStyle = '#141a22';
      c.fillRect(w / 2 - 60, 236, 120, 6);
      c.fillStyle = tint;
      c.fillRect(w / 2 - 60, 236, 84, 6);
    }
    cluster.map.needsUpdate = true;
    // Centre screen: a moving map and what is playing.
    const s = display.c, W = display.w, H = display.h;
    s.fillStyle = '#070b11';
    s.fillRect(0, 0, W, H);
    s.save();
    s.beginPath();
    s.rect(0, 0, W * 0.64, H);
    s.clip();
    s.translate(W * 0.32, H * 0.66);
    s.rotate(heading);
    s.strokeStyle = '#1c2633';
    s.lineWidth = 7;
    for (let i = -7; i < 8; i++) { s.beginPath(); s.moveTo(i * 74, -600); s.lineTo(i * 74 + 40, 600); s.moveTo(-600, i * 66); s.lineTo(600, i * 66 - 30); s.stroke(); }
    s.strokeStyle = tint;
    s.lineWidth = 11;
    s.beginPath();
    s.moveTo(0, 500);
    s.bezierCurveTo(0, 40, 0, -60, 60, -150);
    s.bezierCurveTo(120, -240, 60, -330, 90, -600);
    s.stroke();
    s.restore();
    s.fillStyle = '#fff';
    s.beginPath();
    s.moveTo(W * 0.32, H * 0.6);
    s.lineTo(W * 0.32 + 15, H * 0.72);
    s.lineTo(W * 0.32, H * 0.69);
    s.lineTo(W * 0.32 - 15, H * 0.72);
    s.fill();
    s.fillStyle = '#0c121b';
    s.fillRect(W * 0.64, 0, W * 0.36, H);
    const label = (text, y, size, color) => { s.fillStyle = color; s.font = `300 ${size}px Inter,Helvetica,sans-serif`; s.fillText(text, W * 0.68, y); };
    label('Radio', 46, 19, '#8f98a4');
    label('RUULA FM', 84, 32, '#fff');
    s.fillStyle = '#1b2430';
    s.fillRect(W * 0.68, 112, 180, 4);
    s.fillStyle = tint;
    s.fillRect(W * 0.68, 112, 104, 4);
    label('Climate', 186, 19, '#8f98a4');
    label('68°F', 228, 38, '#fff');
    label('Highway', 290, 19, '#8f98a4');
    label('Straight on', 322, 24, '#fff');
    display.map.needsUpdate = true;
  }

  // Cut the scan's own dashboard, wheel, console and seats out of the car, and
  // move in. The car must be standing level.
  let lining;
  const trimmed = new Map();
  // The scans' flat door linings go too: the door cards stand in front of them.
  const lined = [door.y0 - 0.02, door.z0, door.y1 + 0.035, door.z1], gone = [...L.out, ...[-1, 1].map((s) => [s < 0 ? -door.x - 0.09 : 0.6, lined[0], lined[1], s < 0 ? -0.6 : door.x + 0.09, lined[2], lined[3]])];
  // Triangles are split along the boxes' faces, so the cut edges are straight.
  function carve(g, matrix, v) {
    const names = Object.keys(g.attributes), sizes = names.map((k) => g.attributes[k].itemSize), count = g.index ? g.index.count : g.attributes.position.count, out = names.map(() => []);
    let touched = false;
    // Each corner is its car-space place, then every attribute in turn.
    const corner = (i) => {
      const all = v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(matrix).toArray();
      names.forEach((k, a) => { for (let c = 0; c < sizes[a]; c++) all.push(g.attributes[k].getComponent(i, c)); });
      return all;
    };
    const keep = (poly) => {
      for (let i = 1; i + 1 < poly.length; i++) for (const q_ of [poly[0], poly[i], poly[i + 1]]) {
        let at = 3;
        names.forEach((k, a) => { for (let c = 0; c < sizes[a]; c++) out[a].push(q_[at++]); });
      }
    };
    for (let i = 0; i < count; i += 3) {
      let polys = [[0, 1, 2].map((k) => corner(g.index ? g.index.getX(i + k) : i + k))];
      for (const b of gone) {
        const next = [];
        for (let poly of polys) {
          if ([0, 1, 2].some((a) => poly.every((c) => c[a] <= b[a]) || poly.every((c) => c[a] >= b[a + 3]))) { next.push(poly); continue; }
          const spare = [];
          for (let f = 0; f < 6 && poly.length > 2; f++) {
            const a = f % 3, inside = (c) => (f < 3 ? c[a] - b[a] : b[a + 3] - c[a]), yes = [], no = [];
            poly.forEach((c, k) => {
              const d = poly[(k + 1) % poly.length], x = inside(c), y = inside(d);
              (x > 0 ? yes : no).push(c);
              if (x > 0 !== y > 0) { const m_ = c.map((n, q_) => n + ((d[q_] - n) * x) / (x - y)); yes.push(m_); no.push(m_); }
            });
            if (no.length > 2) spare.push(no);
            poly = yes;
          }
          if (poly.length > 2) (touched = true), next.push(...spare);
          else next.push(...spare);
        }
        polys = next;
      }
      polys.forEach(keep);
    }
    if (!touched) return null;
    const r = new T.BufferGeometry();
    names.forEach((k, a) => r.setAttribute(k, new T.Float32BufferAttribute(out[a], sizes[a])));
    r.setIndex([...Array(out[names.indexOf('position')].length / 3).keys()]);
    return r;
  }
  function fit(body, car) {
    car.updateMatrixWorld(true);
    root.matrixAutoUpdate = false;
    root.matrix.copy(body.matrixWorld).invert().multiply(car.matrixWorld);
    const cut = [], e = new T.Matrix4(), v = new T.Vector3(), turn = new T.Matrix4().copy(car.matrixWorld).invert();
    body.traverse((o) => {
      if (!o.isMesh || !/^(Interior|Cabin|Trim)$/.test(o.material.name) || /Wheel|Bumper/.test(o.name + o.parent.name)) return;
      if (!trimmed.has(o.geometry)) trimmed.set(o.geometry, carve(o.geometry, e.multiplyMatrices(turn, o.matrixWorld), v));
      if (trimmed.get(o.geometry)) cut.push(o);
    });
    for (const o of cut) {
      // The cabin scene at the start wants the whole thing.
      o.userData.whole = o.geometry;
      o.geometry = trimmed.get(o.geometry);
    }
    body.traverse((o) => {
      if (o.isMesh && /^(Interior|Cabin)$/.test(o.material.name)) {
        o.material = lining ??= lit(new T.MeshStandardMaterial({ name: o.material.name, color: 0x1f1f22, roughness: 0.86, side: T.DoubleSide }));
      }
    });
    body.add(root);
  }
  root.traverse((o) => o.isMesh && (o.userData.cockpit = true));
  let last = -1;
  const place = new T.Matrix4();
  return {
    root, fit,
    triangles: root.userData.triangles,
    eye: V(wx, L.wheel.at[1] + 0.265, L.seat.z + 0.13),
    // Where the garage looks from, and at what.
    seat: V(0.02, L.seat.y + S.h + 0.13, S.z + 0.5),
    style(build) {
      glow.set(build.ambient);
      shared.glowColor.value.copy(glow).multiplyScalar(glow.getHex() ? 0.9 : 0);
      m.strip.color.copy(glow).multiplyScalar(2.6);
      if (!glow.getHex()) m.strip.color.set(0x0c0d0f);
      m.seat.color.set(build.upholstery);
      m.insert.color.set(build.upholstery).multiplyScalar(0.72);
      const light = m.seat.color.r + m.seat.color.g + m.seat.color.b > 0.5;
      m.thread.color.set(light ? 0x2a2a2c : 0xb9bcc0);
      doors.visible = !build.doors;
      last = -1;
    },
    update(car, state, day = 0.5, near = true) {
      place.copy(car.matrixWorld).invert();
      shared.carFrame.value.copy(place);
      shared.lift.value = 0.09 + 0.3 * day;
      wheel.rotation.z = 0;
      wheel.rotateZ(clamp(state.steer ?? 0, -1, 1) * 2.1);
      const now = performance.now();
      if (last > 0 && (!near || now - last < 90)) return;
      last = now;
      instruments(state);
    },
  };
}
