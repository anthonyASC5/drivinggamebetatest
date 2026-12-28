import { prop } from '../systems/Props.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasMap } from '../world.js';
import { flatten } from '../systems/Models.js';

// A close-up cockpit for the opening. It replaces the simplified dashboard of
// the driving model while the camera is inside. Coordinates are car-local metres.
const V = (x, y, z) => new T.Vector3(x, y, z);
const GRAIN = 13;
const WHEEL = V(-0.362, 0.865, -0.36);

// The side window leans in towards the roof.
export const glassX = (y) => {
  const t = y - 0.95;
  return -0.772 + 0.235 * t + 0.45 * t * t;
};

function rounded(w, h, d, r, n = 5) {
  const g = new T.BoxGeometry(w, h, d, n * 2, n * 2, n * 2),
    p = g.attributes.position,
    v = V(0, 0, 0),
    core = V(0, 0, 0),
    half = V(w / 2 - r, h / 2 - r, d / 2 - r);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Pull grid lines into the corner arcs so flat faces stay flat.
    for (const k of ['x', 'y', 'z']) {
      const full = half[k] + r,
        t = v[k] / full;
      v[k] = Math.sign(t) * (Math.abs(t) > 0.55 ? half[k] + ((Math.abs(t) - 0.55) / 0.45) * r : (Math.abs(t) / 0.55) * half[k]);
    }
    core.copy(v).clamp(half.clone().negate(), half);
    v.sub(core);
    if (v.lengthSq() > 1e-12) v.setLength(r);
    v.add(core);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
function grain(size, cells, contrast) {
  return canvasMap(size, size, (c) => {
    const image = c.createImageData(size, size),
      points = [];
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < cells * cells; i++) points.push([(i % cells) + rnd(), Math.floor(i / cells) + rnd()]);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = (x / size) * cells,
          v = (y / size) * cells;
        let a = 9,
          b = 9;
        for (let j = -1; j <= 1; j++)
          for (let i = -1; i <= 1; i++) {
            const cx = Math.floor(u) + i,
              cy = Math.floor(v) + j,
              q = points[((cx + cells) % cells) + ((cy + cells) % cells) * cells];
            const px = q[0] + (cx - ((cx + cells) % cells)),
              py = q[1] + (cy - ((cy + cells) % cells)),
              d = Math.hypot(u - px, v - py);
            if (d < a) [a, b] = [d, a];
            else if (d < b) b = d;
          }
        const k = Math.min(255, 255 * Math.min(1, (b - a) * contrast));
        image.data.set([k, k, k, 255], (x + y * size) * 4);
      }
    c.putImageData(image, 0, 0);
  });
}

function dials() {
  return canvasMap(2048, 820, (c) => {
    c.fillStyle = '#030405';
    c.fillRect(0, 0, 2048, 820);
    const gauge = (x, y, r, labels, unit, value, red) => {
      const g = c.createRadialGradient(x, y, r * 0.2, x, y, r);
      g.addColorStop(0, '#10151b');
      g.addColorStop(0.86, '#07090c');
      g.addColorStop(0.94, '#3a4149');
      g.addColorStop(1, '#0a0c0e');
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
      const n = (labels.length - 1) * 5,
        angle = (t) => Math.PI * (0.78 + 1.44 * t);
      for (let i = 0; i <= n; i++) {
        const a = angle(i / n),
          big = i % 5 === 0;
        c.strokeStyle = i / n >= red ? '#ff3a22' : '#ece6da';
        c.lineWidth = big ? 8 : 3;
        c.beginPath();
        c.moveTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86);
        c.lineTo(x + Math.cos(a) * r * (big ? 0.74 : 0.8), y + Math.sin(a) * r * (big ? 0.74 : 0.8));
        c.stroke();
        if (big) {
          c.fillStyle = '#f2ebdd';
          c.font = `600 ${r * 0.13}px Arial`;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(labels[i / 5], x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6);
        }
      }
      c.fillStyle = '#a9a296';
      c.font = `${r * 0.09}px Arial`;
      c.fillText(unit, x, y + r * 0.34);
      const a = angle(value);
      c.shadowColor = '#ff2a10';
      c.shadowBlur = 24;
      c.strokeStyle = '#ff4a26';
      c.lineWidth = 11;
      c.beginPath();
      c.moveTo(x - Math.cos(a) * r * 0.12, y - Math.sin(a) * r * 0.12);
      c.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
      c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = '#15181b';
      c.beginPath();
      c.arc(x, y, r * 0.13, 0, 7);
      c.fill();
    };
    gauge(500, 420, 370, ['0', '1', '2', '3', '4', '5', '6', '7', '8'], '1/min × 1000', 0, 0.8);
    gauge(1548, 420, 370, ['0', '25', '50', '75', '100', '125', '150', '175'], 'mph', 0, 2);
    gauge(1024, 190, 130, ['C', '', 'H'], '°C', 0.12, 2);
    gauge(1024, 690, 118, ['0', '½', '1'], 'fuel', 0.3, 2);
    c.fillStyle = '#250503';
    c.fillRect(884, 338, 280, 210);
    c.fillStyle = '#ff5a35';
    c.font = '700 84px Courier New';
    c.fillText('03:47', 1024, 398);
    c.font = '700 38px Courier New';
    c.fillText('CHECK ENGINE', 1024, 468);
    c.fillText('DOOR LOCKED', 1024, 514);
    for (const [x, y, t, color] of [
      [330, 640, '⚠', '#ffab1f'],
      [430, 680, '●', '#ff2d1c'],
      [570, 680, '✚', '#ffab1f'],
      [670, 640, '!', '#ff2d1c'],
    ]) {
      c.fillStyle = color;
      c.font = '700 62px Arial';
      c.fillText(t, x, y);
    }
  });
}
const radio = () =>
  canvasMap(1024, 420, (c) => {
    c.fillStyle = '#040608';
    c.fillRect(0, 0, 1024, 420);
    c.fillStyle = '#7f1409';
    c.fillRect(0, 0, 1024, 92);
    c.textAlign = 'center';
    c.fillStyle = '#ffe9dc';
    c.font = '800 54px Arial';
    c.fillText('EMERGENCY ALERT', 512, 64);
    c.fillStyle = '#ff9d4a';
    c.font = '600 45px Courier New';
    ['STAY INDOORS. LOCK ALL DOORS.', 'DO NOT APPROACH THE INFECTED.', '— SIGNAL LOST —'].forEach((t, i) =>
      c.fillText(t, 512, 176 + i * 74),
    );
    c.globalAlpha = 0.22;
    for (let y = 0; y < 420; y += 4) {
      c.fillStyle = '#000';
      c.fillRect(0, y, 1024, 2);
    }
  });
const phone = () =>
  canvasMap(512, 1024, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 1024);
    g.addColorStop(0, '#22344f');
    g.addColorStop(1, '#0d1420');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 1024);
    c.textAlign = 'center';
    c.fillStyle = '#fff';
    c.font = '300 130px Arial';
    c.fillText('03:47', 256, 220);
    c.fillStyle = '#ffffff30';
    c.fillRect(34, 330, 444, 150);
    c.fillRect(34, 500, 444, 150);
    c.textAlign = 'left';
    c.fillStyle = '#fff';
    c.font = '700 42px Arial';
    c.fillText('Mom', 62, 388);
    c.fillText('Mom', 62, 558);
    c.font = '34px Arial';
    c.fillText('Missed call (14)', 62, 442);
    c.fillText('Please don’t stop driving', 62, 612, 400);
    c.strokeStyle = '#ffffffb0';
    c.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      let x = 390,
        y = 820,
        a = i * 0.7;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 9; k++) {
        a += (Math.random() - 0.5) * 0.7;
        x += Math.cos(a) * 45;
        y += Math.sin(a) * 45;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });

function fracture(c, x, y, reach, rays, strength = 1) {
  c.save();
  c.lineCap = 'round';
  const spokes = [];
  for (let i = 0; i < rays; i++) {
    const points = [[x, y]];
    let a = (i / rays) * Math.PI * 2 + Math.random() * 0.25,
      r = 0;
    const length = reach * (0.45 + Math.random() * 0.75);
    while (r < length) {
      const d = 9 + Math.random() * 20;
      r += d;
      a += (Math.random() - 0.5) * 0.24;
      const q = points.at(-1);
      points.push([q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d]);
    }
    spokes.push(points);
    // A dark offset line gives each crack some thickness.
    for (const [shift, color, width] of [
      [1.6, '#02060a', 2.6],
      [0, '#e9f6ff', 1.5],
    ]) {
      c.strokeStyle = color;
      c.globalAlpha = 0.85 * strength;
      c.lineWidth = width;
      c.beginPath();
      points.forEach((p) => c.lineTo(p[0] + shift, p[1] + shift));
      c.stroke();
    }
  }
  c.strokeStyle = '#d6ecf7';
  for (let ring = 1; ring < 9; ring++)
    spokes.forEach((a, i) => {
      const b = spokes[(i + 1) % rays];
      if (!a[ring] || !b[ring] || Math.random() < 0.3 + 0.07 * ring) return;
      c.globalAlpha = (0.75 - ring * 0.06) * strength;
      c.lineWidth = 1.2;
      c.beginPath();
      const j = Math.max(1, Math.min(b.length - 1, ring + Math.floor(Math.random() * 3) - 1));
      c.moveTo(...a[ring]);
      c.lineTo(...b[j]);
      c.stroke();
    });
  // Crushed glass whitens the point of impact.
  for (let i = 0; i < rays * 9; i++) {
    const a = Math.random() * 7,
      r = reach * 0.24 * Math.random() ** 1.7,
      l = 4 + Math.random() * 13,
      u = Math.random() * 7;
    c.globalAlpha = (0.3 + Math.random() * 0.6) * strength;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    c.lineTo(x + Math.cos(a) * r + Math.cos(u) * l, y + Math.sin(a) * r + Math.sin(u) * l);
    c.stroke();
  }
  const g = c.createRadialGradient(x, y, 0, x, y, reach * 0.16);
  g.addColorStop(0, '#f4fbffd0');
  g.addColorStop(1, '#f4fbff00');
  c.globalAlpha = strength;
  c.fillStyle = g;
  c.fillRect(x - reach, y - reach, reach * 2, reach * 2);
  c.restore();
}

// Pane texture: cracks, breath and bloody palms accumulate on a canvas.
function sideWindow() {
  const g = new T.PlaneGeometry(1, 1, 60, 24),
    p = g.attributes.position,
    uv = g.attributes.uv,
    z0 = -0.7,
    z1 = 0.37,
    y0 = 0.945,
    y1 = 1.34;
  for (let i = 0; i < p.count; i++) {
    const y = T.MathUtils.lerp(y0, y1, uv.getY(i)),
      from = z0 + Math.max(0, y - 1) * 2.2,
      z = T.MathUtils.lerp(z1, from, uv.getX(i));
    p.setXYZ(i, glassX(y) + 0.004, y, z);
    uv.setX(i, (z1 - z) / (z1 - z0));
  }
  g.computeVertexNormals();
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 576;
  const c = canvas.getContext('2d'),
    map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.3, side: T.DoubleSide }),
  );
  mesh.renderOrder = 6;
  const px = (y, z) => [((z1 - z) / (z1 - z0)) * 1536, (1 - (y - y0) / (y1 - y0)) * 576];
  return {
    mesh,
    clear() {
      c.clearRect(0, 0, 1536, 576);
      // Grime and rain spots catch the street light even before the attack.
      for (let i = 0; i < 520; i++) {
        c.fillStyle = `rgba(190,210,220,${0.05 + Math.random() * 0.16})`;
        c.beginPath();
        c.ellipse(Math.random() * 1536, Math.random() * 576, 1 + Math.random() * 3, 1 + Math.random() * 5, 0, 0, 7);
        c.fill();
      }
      const g = c.createLinearGradient(0, 576, 0, 330);
      g.addColorStop(0, 'rgba(120,130,130,.4)');
      g.addColorStop(1, 'rgba(120,130,130,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 1536, 576);
      map.needsUpdate = true;
    },
    palm(y, z, side) {
      const [x, v] = px(y, z),
        s = 13.5;
      c.save();
      c.translate(x, v);
      c.fillStyle = `rgba(${70 + Math.random() * 30},6,4,${0.3 + Math.random() * 0.25})`;
      const blot = (a, b, w, h, r) => {
        c.beginPath();
        c.ellipse(a * s * side, -b * s, w * s, h * s, r * side, 0, 7);
        c.fill();
      };
      blot(0, 4.4, 3.3, 3.9, 0);
      for (const [a, b, r] of [[-4.6, 11.4, -0.36], [-1.9, 14.2, -0.13], [1.1, 14.8, 0.05], [4.2, 13.2, 0.24], [7, 7.2, 0.75]]) blot(a, b, 0.85, 2.8, r);
      // Fingers drag downwards when the hand slides off.
      for (let i = 0; i < 16; i++) {
        const a = (Math.random() - 0.5) * 10 * s,
          l = 40 + Math.random() * 190,
          g = c.createLinearGradient(0, -60, 0, l);
        g.addColorStop(0, 'rgba(92,8,5,.42)');
        g.addColorStop(1, 'rgba(60,4,3,0)');
        c.fillStyle = g;
        c.fillRect(a, -60 + Math.random() * 50, 2 + Math.random() * 7, l);
      }
      c.restore();
      map.needsUpdate = true;
    },
    crack(y, z, level) {
      fracture(c, ...px(y, z), 130 + level * 105, 13 + level * 2, 0.95);
      map.needsUpdate = true;
    },
    fog(y, z) {
      const [x, v] = px(y, z),
        g = c.createRadialGradient(x, v, 5, x, v, 100);
      g.addColorStop(0, 'rgba(200,214,216,.07)');
      g.addColorStop(1, 'rgba(200,214,216,0)');
      c.fillStyle = g;
      c.fillRect(x - 100, v - 100, 200, 200);
      map.needsUpdate = true;
    },
  };
}

export function cabin() {
  const root = new T.Group();
  const hide = grain(512, 34, 2.4),
    weave = grain(256, 40, 1.6);
  const std = (color, roughness, metalness = 0, extra = {}) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide, ...extra });
  const m = {
    leather: std(0x23211f, 0.58, 0, { bumpMap: hide, bumpScale: 0.7 }),
    seat: std(0x2b2724, 0.62, 0, { bumpMap: hide, bumpScale: 0.6 }),
    plastic: std(0x15171a, 0.66, 0, { bumpMap: weave, bumpScale: 0.6 }),
    gloss: std(0x090a0c, 0.12, 0.2),
    chrome: std(0xb9bec4, 0.18, 0.95),
    alloy: std(0x82868b, 0.34, 0.85),
    thread: std(0xa99a86, 0.85),
    dark: std(0x040405, 0.9),
    paper: std(0xb8aa90, 0.9),
    cardboard: std(0x4e3220, 0.85),
    pine: std(0x215a2b, 0.9),
    amber: new T.MeshBasicMaterial({ color: new T.Color(1.7, 0.42, 0.05) }),
    hazard: new T.MeshBasicMaterial({ color: 0x220402 }),
    white: new T.MeshBasicMaterial({ color: new T.Color(0.8, 0.72, 0.6) }),
  };
  const batches = new Map();
  const add = (material, g) => {
    if (g.index === null) g = g.clone();
    else g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    // Project the grain from the surface so every part shares one real scale.
    const { position, normal, uv } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = Math.abs(normal.getX(i)),
        y = Math.abs(normal.getY(i)),
        z = Math.abs(normal.getZ(i));
      uv.setXY(
        i,
        (x > y && x > z ? position.getZ(i) : position.getX(i)) * GRAIN,
        (y > x && y > z ? position.getZ(i) : position.getY(i)) * GRAIN,
      );
    }
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(g);
  };
  const flush = (parent) => {
    for (const [material, list] of batches) {
      const mesh = new T.Mesh(mergeGeometries(list), material);
      mesh.layers.set(1);
      parent.add(mesh);
    }
    batches.clear();
  };
  const cylinder = (r, h, n = 48, r2 = r) => new T.CylinderGeometry(r, r2, h, n, 1);
  const ring = (r, t) => new T.TorusGeometry(r, t, 18, 72);

  // Dashboard: one smooth profile swept across the car, with a driver recess.
  const profile = new T.CatmullRomCurve3(
    [
      [0.93, -1.0], [0.975, -0.93], [0.995, -0.82], [0.998, -0.7], [0.992, -0.6], [0.978, -0.535], [0.955, -0.5],
      [0.925, -0.492], [0.89, -0.495], [0.868, -0.515], [0.85, -0.522], [0.8, -0.515], [0.75, -0.525], [0.7, -0.56],
      [0.65, -0.63], [0.6, -0.74],
    ].map(([y, z]) => V(0, y, z)),
    false,
    'centripetal',
  );
  const nx = 150,
    ny = 130,
    P = [],
    U = [],
    I = [];
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= ny; j++) {
      const x = -0.695 + (i / nx) * 1.39,
        q = profile.getPointAt(j / ny),
        d = Math.abs(x + 0.362),
        recess = T.MathUtils.smoothstep(0.185 - d, 0, 0.03),
        face = T.MathUtils.smoothstep(q.z, -0.6, -0.5) * T.MathUtils.smoothstep(q.y, 0.8, 0.85) * T.MathUtils.smoothstep(0.985 - q.y, 0, 0.02);
      let y = q.y - 0.02 * (x / 0.69) ** 4,
        z = q.z - recess * face * 0.115 + 0.02 * (x / 0.69) ** 2;
      // The top pad rises into a hood above the instruments.
      y += 0.036 * T.MathUtils.smoothstep(0.21 - d, 0, 0.075) * T.MathUtils.smoothstep(q.z, -0.8, -0.66) * T.MathUtils.smoothstep(q.y, 0.95, 0.975);
      P.push(x, y, z);
      U.push(x * 7, (j / ny) * 5.6);
      if (i < nx && j < ny) {
        const a = i * (ny + 1) + j,
          b = a + ny + 1;
        I.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  const dash = new T.BufferGeometry();
  dash.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  dash.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
  dash.setIndex(I);
  dash.computeVertexNormals();
  add(m.leather, dash);
  // Twin rows of stitching follow the lip.
  for (let i = 0; i < 118; i++) {
    const x = -0.67 + (i / 117) * 1.34;
    if (Math.abs(x + 0.362) < 0.2) continue;
    for (const [y, z] of [[0.981, -0.551], [0.9845, -0.566]])
      add(m.thread, new T.CapsuleGeometry(0.0011, 0.0055, 3, 6).rotateZ(Math.PI / 2 + 0.12).translate(x, y - 0.02 * (x / 0.69) ** 4 + 0.0015, z + 0.02 * (x / 0.69) ** 2));
  }
  // Brushed trim strip and glovebox seam on the passenger side.
  add(m.alloy, rounded(0.56, 0.026, 0.012, 0.005).translate(0.39, 0.86, -0.503));
  add(m.dark, rounded(0.44, 0.0025, 0.01, 0.001, 2).translate(0.43, 0.835, -0.513));
  add(m.dark, rounded(0.44, 0.0025, 0.01, 0.001, 2).translate(0.43, 0.705, -0.553));
  add(m.chrome, rounded(0.07, 0.014, 0.012, 0.005).translate(0.43, 0.815, -0.508));

  const vent = (x, y, z) => {
    add(m.chrome, ring(0.0435, 0.0042).translate(x, y, z + 0.012));
    add(m.plastic, ring(0.0385, 0.0036).translate(x, y, z + 0.011));
    add(m.dark, cylinder(0.041, 0.006).rotateX(Math.PI / 2).translate(x, y, z - 0.004));
    for (let k = -3; k <= 3; k++) {
      const w = 2 * Math.sqrt(0.037 ** 2 - (k * 0.0102) ** 2);
      add(m.plastic, rounded(w, 0.0022, 0.017, 0.001, 2).rotateX(0.35).translate(x, y + k * 0.0102, z + 0.006));
    }
    add(m.plastic, rounded(0.006, 0.07, 0.006, 0.002, 2).translate(x, y, z + 0.013));
    add(m.alloy, new T.SphereGeometry(0.0065, 20, 14).translate(x, y, z + 0.017));
  };
  for (const x of [-0.625, -0.105, 0.0, 0.625]) vent(x, 0.922, -0.492 + 0.02 * (x / 0.69) ** 2);

  // Instrument cluster behind the wheel.
  const cluster = new T.MeshBasicMaterial({ map: dials(), color: 0x000000 });
  const panel = new T.Mesh(new T.PlaneGeometry(0.31, 0.124), cluster);
  panel.position.set(-0.362, 0.914, -0.585);
  panel.rotation.x = -0.26;
  panel.layers.set(1);
  root.add(panel);
  for (const x of [-0.4413, -0.2827]) add(m.chrome, ring(0.0555, 0.0024).rotateX(-0.26).translate(x, 0.9145, -0.581));

  // Center stack: display, climate knobs and rows of backlit buttons.
  add(m.gloss, rounded(0.215, 0.215, 0.05, 0.012).rotateX(-0.12).translate(0, 0.762, -0.508));
  const screen = new T.MeshBasicMaterial({ map: radio(), color: 0x000000 });
  const display = new T.Mesh(new T.PlaneGeometry(0.182, 0.0745), screen);
  display.position.set(0, 0.815, -0.4885);
  display.rotation.x = -0.12;
  display.layers.set(1);
  root.add(display);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.031,
        y = 0.757 - j * 0.02,
        z = -0.482 + (0.762 - y) * 0.12;
      add(m.plastic, rounded(0.0265, 0.0155, 0.009, 0.003, 3).translate(x, y, z));
      if (!(j === 0 && (i === 2 || i === 3))) add(m.amber, rounded(0.0095, 0.0015, 0.001, 0.0004, 1).translate(x, y, z + 0.0048));
    }
  add(m.hazard, new T.TorusGeometry(0.0048, 0.0009, 6, 3).rotateZ(Math.PI / 2).translate(0, 0.757, -0.4768));
  for (const x of [-0.068, 0, 0.068]) {
    const z = -0.468;
    add(m.chrome, ring(0.0245, 0.0018).translate(x, 0.698, z - 0.006));
    const knob = new T.LatheGeometry([[0.0225, 0], [0.0225, 0.004], [0.019, 0.006], [0.0178, 0.021], [0.0162, 0.0235], [0, 0.0238]].map(([a, b]) => new T.Vector2(a, b)), 64).rotateX(Math.PI / 2);
    add(m.plastic, knob.translate(x, 0.698, z - 0.006));
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      add(m.plastic, rounded(0.0012, 0.0012, 0.013, 0.0005, 1).translate(x + Math.cos(a) * 0.0187, 0.698 + Math.sin(a) * 0.0187, z + 0.007));
    }
    add(m.white, rounded(0.0014, 0.009, 0.001, 0.0004, 1).translate(x, 0.707, z + 0.018));
  }

  // Tunnel console, gear lever, handbrake, coffee and a dropped phone.
  add(m.plastic, rounded(0.2, 0.1, 0.62, 0.022).translate(0, 0.505, -0.2));
  add(m.gloss, rounded(0.158, 0.006, 0.42, 0.003).translate(0, 0.557, -0.24));
  add(m.chrome, rounded(0.108, 0.006, 0.116, 0.003).translate(0, 0.561, -0.3));
  const boot = new T.CylinderGeometry(0.013, 0.05, 0.088, 72, 40, true),
    bp = boot.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const y = bp.getY(i),
      a = Math.atan2(bp.getZ(i), bp.getX(i)),
      k = 1 + 0.1 * Math.sin(y * 300 + Math.sin(a * 2) * 1.2) + 0.05 * Math.sin(a * 5);
    bp.setXYZ(i, bp.getX(i) * k, y, bp.getZ(i) * k);
  }
  boot.computeVertexNormals();
  add(m.leather, boot.translate(0, 0.607, -0.3));
  add(m.chrome, cylinder(0.0065, 0.05).translate(0, 0.668, -0.3));
  add(m.leather, new T.SphereGeometry(0.0245, 48, 32).scale(1, 1.12, 1.12).translate(0, 0.705, -0.3));
  add(m.chrome, cylinder(0.0135, 0.003).translate(0, 0.7315, -0.3));
  add(m.leather, new T.CapsuleGeometry(0.0155, 0.15, 12, 32).rotateX(Math.PI / 2 + 0.32).translate(-0.045, 0.61, -0.03));
  add(m.chrome, cylinder(0.0065, 0.018).rotateX(Math.PI / 2 + 0.32).translate(-0.045, 0.642, -0.128));
  for (const z of [-0.185, -0.105]) add(m.chrome, ring(0.0375, 0.0022).rotateX(Math.PI / 2).translate(0.045, 0.561, z));
  const cup = V(0.045, 0, -0.185);
  add(m.paper, new T.CylinderGeometry(0.038, 0.028, 0.105, 64, 1, true).translate(cup.x, 0.612, cup.z));
  add(m.cardboard, new T.CylinderGeometry(0.0368, 0.0322, 0.045, 64, 1, true).translate(cup.x, 0.614, cup.z));
  add(m.gloss, new T.LatheGeometry([[0, 0.006], [0.03, 0.006], [0.033, 0.011], [0.0385, 0.009], [0.04, 0.0], [0.038, -0.003]].map(([a, b]) => new T.Vector2(a, b)), 64).translate(cup.x, 0.665, cup.z));
  const lit = new T.MeshBasicMaterial({ map: phone(), color: 0x000000 });
  const handset = new T.Group();
  handset.add(new T.Mesh(rounded(0.073, 0.0085, 0.149, 0.004), m.gloss));
  const face = new T.Mesh(new T.PlaneGeometry(0.067, 0.14), lit);
  face.rotation.x = -Math.PI / 2;
  face.position.y = 0.0045;
  handset.add(face);
  handset.position.set(0.47, 0.514, -0.13);
  handset.rotation.set(0.05, 0.5, 0);
  handset.traverse((o) => o.layers.set(1));
  root.add(handset);

  // Door card with armrest, pull handle, speaker and switches.
  add(m.leather, rounded(0.03, 0.035, 1.0, 0.014).translate(-0.705, 0.945, -0.1));
  add(m.leather, rounded(0.075, 0.05, 0.56, 0.022).translate(-0.678, 0.725, -0.02));
  add(m.alloy, rounded(0.012, 0.018, 0.72, 0.005).translate(-0.699, 0.835, -0.08));
  add(m.gloss, rounded(0.052, 0.006, 0.17, 0.003).translate(-0.676, 0.752, -0.17));
  for (let k = 0; k < 4; k++) add(m.plastic, rounded(0.017, 0.009, 0.026, 0.004, 3).translate(-0.688 + (k % 2) * 0.024, 0.757, -0.2 + (k >> 1) * 0.036));
  add(m.chrome, new T.TubeGeometry(new T.CatmullRomCurve3([V(-0.697, 0.875, -0.3), V(-0.662, 0.88, -0.28), V(-0.655, 0.88, -0.22), V(-0.695, 0.872, -0.185)]), 40, 0.0075, 14));
  add(m.chrome, ring(0.082, 0.003).rotateY(Math.PI / 2).translate(-0.694, 0.59, -0.42));
  for (let i = 1; i < 9; i++)
    for (let k = 0; k < i * 7; k++) {
      const a = (k / (i * 7)) * Math.PI * 2;
      add(m.dark, new T.SphereGeometry(0.0026, 8, 6).translate(-0.6935, 0.59 + Math.sin(a) * i * 0.0092, -0.42 + Math.cos(a) * i * 0.0092));
    }
  add(m.plastic, new T.CapsuleGeometry(0.0045, 0.02, 6, 16).translate(-0.712, 0.975, 0.27));

  // Column stalks and the ignition key.
  for (const s of [-1, 1]) add(m.plastic, new T.CapsuleGeometry(0.0085, 0.085, 8, 24).rotateZ(Math.PI / 2 - s * 0.14).translate(WHEEL.x + s * 0.09, 0.872, -0.42));
  add(m.plastic, new T.CapsuleGeometry(0.042, 0.13, 16, 40).rotateX(Math.PI / 2 - 0.38).translate(WHEEL.x, 0.82, -0.46));
  add(m.chrome, cylinder(0.0145, 0.012).rotateZ(Math.PI / 2 - 0.3).translate(-0.302, 0.805, -0.44));
  add(m.alloy, rounded(0.036, 0.022, 0.004, 0.002).rotateZ(-0.3).translate(-0.281, 0.799, -0.44));

  // Interior mirror.
  add(m.plastic, rounded(0.235, 0.068, 0.034, 0.016).rotateY(0.24).rotateX(0.1).translate(0.0, 1.262, -0.245));
  add(m.chrome, rounded(0.214, 0.052, 0.003, 0.0012).rotateY(0.24).rotateX(0.1).translate(0.0043, 1.2635, -0.2275));
  add(m.plastic, cylinder(0.007, 0.075, 24).rotateX(0.7).translate(0, 1.305, -0.275));
  flush(root);

  // Everything on the wheel turns together.
  const wheel = new T.Group();
  wheel.position.copy(WHEEL);
  wheel.rotation.x = -0.42;
  const rim = new T.TorusGeometry(0.178, 0.0155, 32, 200),
    rp = rim.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    // Thumb rests thicken the rim at ten and two.
    const x = rp.getX(i), y = rp.getY(i), a = Math.atan2(y, Math.abs(x)), l = Math.hypot(x, y), k = 0.3 * Math.exp(-(((a - 0.55) * 5) ** 2));
    const e = (l - 0.178) * k;
    rp.setXYZ(i, x + (x / l) * e, y + (y / l) * e, rp.getZ(i) * (1 + k));
  }
  rim.computeVertexNormals();
  add(m.leather, rim);
  for (let i = 0; i < 190; i++) {
    const a = (i / 190) * Math.PI * 2;
    add(m.thread, new T.CapsuleGeometry(0.0009, 0.0042, 3, 5).rotateZ(i % 2 ? 0.5 : -0.5).translate(0.1625, 0, 0.0035).rotateZ(a));
  }
  const pad = new T.SphereGeometry(1, 72, 48),
    pp = pad.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i), y = pp.getY(i), q = Math.pow(x ** 4 + y ** 4, 0.25) / (Math.hypot(x, y) || 1);
    pp.setXYZ(i, (x / (q || 1)) * 0.079, (y / (q || 1)) * (y < 0 ? 0.066 : 0.056) - 0.004, pp.getZ(i) * 0.03 - 0.004);
  }
  pad.computeVertexNormals();
  add(m.leather, pad);
  for (const [a, w] of [[0.08, 0.044], [Math.PI - 0.08, 0.044], [-Math.PI / 2, 0.062]]) {
    add(m.alloy, rounded(0.115, w, 0.014, 0.006).translate(0.115, 0, -0.008).rotateZ(a));
    add(m.plastic, rounded(0.1, w * 0.62, 0.012, 0.005).translate(0.112, 0, 0.0).rotateZ(a));
  }
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) add(m.gloss, rounded(0.012, 0.0085, 0.006, 0.0025, 3).translate(s * (0.097 + k * 0.0148), 0.008, 0.0065));
  for (let k = 0; k < 4; k++) add(m.chrome, new T.TorusGeometry(0.0082, 0.0013, 12, 48).translate((k - 1.5) * 0.0118, 0, 0.0268));
  flush(wheel);
  root.add(wheel);

  // Pine air freshener on a cord. It swings whenever the car is struck.
  const charm = new T.Group();
  charm.position.set(0.012, 1.232, -0.243);
  const tree = new T.Shape();
  tree.moveTo(0, 0.045);
  for (const [w, y] of [[0.013, 0.022], [0.007, 0.022], [0.019, 0.002], [0.01, 0.002], [0.025, -0.022], [0.005, -0.022], [0.005, -0.034]]) tree.lineTo(w, y);
  for (const [w, y] of [[0.005, -0.034], [0.005, -0.022], [0.025, -0.022], [0.01, 0.002], [0.019, 0.002], [0.007, 0.022], [0.013, 0.022]]) tree.lineTo(-w, y);
  add(m.pine, new T.ExtrudeGeometry(tree, { depth: 0.0015, bevelSize: 0.0006, bevelThickness: 0.0006, bevelSegments: 2 }).translate(0, -0.12, 0));
  add(m.thread, cylinder(0.0006, 0.078, 8).translate(0, -0.038, 0));
  flush(charm);
  root.add(charm);

  // Things the last driver left lying about: one on the dash, the rest on the
  // seat, where a passenger would have to sit on them.
  const place = (parent, name, x, y, z, [rx, ry, rz], scale = 1) => {
    const o = prop(name);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.scale.setScalar(scale);
    parent.add(o);
  };
  const loose = new T.Group();
  place(root, 'duck', 0.44, 0.985, -0.66, [0, -0.5, 0], 0.34);
  place(loose, 'torch', 0.56, 0.52, 0.1, [0, 2.5, 0]);
  place(loose, 'cassette', 0.56, 0.522, -0.2, [-Math.PI / 2 + 0.05, 0, 0.5]);
  root.add(loose);

  // The windshield took a knock before you woke.
  const star = new T.Mesh(
    new T.PlaneGeometry(0.62, 0.62),
    new T.MeshStandardMaterial({
      transparent: true,
      depthWrite: false,
      roughness: 0.3,
      side: T.DoubleSide,
      map: canvasMap(1024, 1024, (c) => fracture(c, 512, 512, 330, 19, 0.8)),
    }),
  );
  star.position.set(0.3, 1.155, -0.6);
  star.rotation.x = -1.09;
  star.renderOrder = 6;
  star.layers.set(1);
  root.add(star);

  const pane = sideWindow();
  pane.mesh.layers.set(1);
  root.add(pane.mesh);

  // Keep the seats, roof and pillars of the supplied car in better materials.
  let shell, original, interior;
  function attach(car) {
    original = car.root.getObjectByName('Body_Interior');
    if (shell) {
      shell.geometry.dispose();
      shell.removeFromParent();
      shell = null;
    }
    if (!original) return;
    // Tuned cars nest their body, so flatten relative to the car itself.
    car.root.updateMatrixWorld(true);
    const fitted = original.geometry;
    original.geometry = original.userData.whole ?? fitted;
    const g = flatten(original, car.root),
      { position, normal } = g.attributes,
      keep = [],
      uv = new Float32Array(position.count * 2),
      c = V(0, 0, 0),
      v = V(0, 0, 0);
    for (let i = 0; i < g.index.count; i += 3) {
      const ids = [0, 1, 2].map((k) => g.index.getX(i + k));
      c.set(0, 0, 0);
      for (const k of ids) c.add(v.fromBufferAttribute(position, k));
      c.divideScalar(3);
      const front = c.z > -1.05 && c.z < -0.2 && c.y > 0.44 && c.y < 1.06 && Math.abs(c.x) < 0.685,
        tunnel = Math.abs(c.x) < 0.11 && c.y < 0.62 && c.z > -0.6 && c.z < 0.1,
        mirror = Math.abs(c.x) < 0.2 && c.y > 1.17 && c.y < 1.325 && c.z < 0 && c.z > -0.4;
      if (!front && !tunnel && !mirror) keep.push(...ids);
    }
    for (let i = 0; i < position.count; i++) {
      const x = Math.abs(normal.getX(i)),
        y = Math.abs(normal.getY(i)),
        z = Math.abs(normal.getZ(i));
      const a = x > y && x > z ? position.getZ(i) : position.getX(i),
        b = y > x && y > z ? position.getZ(i) : position.getY(i);
      uv.set([a * GRAIN, b * GRAIN], i * 2);
    }
    original.geometry = fitted;
    interior = car.cockpit?.root;
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(keep);
    shell = new T.Mesh(g, m.seat);
    shell.layers.set(1);
    root.add(shell);
  }
  let swing = 0,
    rate = 0;
  return {
    root,
    pane,
    wheel,
    loose,
    attach,
    show(on) {
      root.visible = on;
      if (original) original.visible = !on;
      if (interior) interior.visible = !on;
    },
    knock(force) {
      rate += force;
    },
    reset() {
      pane.clear();
      pane.mesh.visible = true;
      swing = rate = 0;
    },
    update(dt, t, power) {
      rate += (-swing * 62 - rate * 1.1) * dt;
      swing += rate * dt;
      charm.rotation.set(swing * 0.7, swing * 0.4, swing);
      // A dying battery flickers the instruments until the engine catches.
      const flicker = power >= 1 ? 1 : power * (0.75 + 0.25 * Math.sin(t * 31) * Math.sin(t * 7.3));
      cluster.color.setScalar(0.95 * flicker);
      screen.color.setScalar(0.85 * flicker * (Math.sin(t * 2.1) > -0.93 ? 1 : 0.2));
      lit.color.setScalar(0.55);
      const blink = t % 0.9 < 0.45 ? 1 : 0;
      m.hazard.color.setRGB(0.15 + 3 * blink, 0.02, 0.01);
      return blink;
    },
  };
}
