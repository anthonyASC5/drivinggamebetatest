import { carPaint } from './Surfaces.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasMap } from './world.js';

const rims = ['Factory', 'Forged five', 'Split ten', 'Turbofan'];
export const choices = {
  hood: ['Hood', 'Stock', 'Vented carbon', 'Twin scoop', 'Deleted'],
  front: ['Front bumper', 'Stock', 'Street', 'Circuit', 'Deleted'],
  rear: ['Rear bumper', 'Stock', 'Street', 'Circuit', 'Deleted'],
  doors: ['Doors', 'Stock', 'Deleted'],
  roof: ['Roof', 'Stock', 'Deleted'],
  trunk: ['Trunk', 'Stock', 'Deleted'],
  fenders: ['Fenders', 'Stock', 'Riveted wide', 'GT arches'],
  skirts: ['Side skirts', 'Stock', 'Blade', 'Winglet'],
  diffuser: ['Diffuser', 'Stock', 'Four fin', 'Race tunnel'],
  splitter: ['Splitter', 'Factory', 'Carbon lip', 'Race tray', 'Deleted'],
  mirrors: ['Mirrors', 'Stock', 'Aero', 'Race stalk', 'Deleted'],
  headlights: ['Headlights', 'Stock', 'Amber blades', 'Ice blades'],
  taillights: ['Taillights', 'Stock', 'Triple slats', 'Light bar', 'Clear lens'],
  spoiler: ['Spoiler', 'Factory', 'Ducktail', 'High mount', 'Deleted'],
  exhaust: ['Exhaust', 'Stock', 'Twin steel', 'Quad black', 'Centre titanium'],
  frontRim: ['Front rims', ...rims],
  rearRim: ['Rear rims', ...rims],
  tires: ['Tires', 'Unlettered', 'Pirelli', 'Michelin', 'Toyo Tires'],
};
export const stance = {
  height: ['Ride height', -48, 48, 1, 'mm'],
  rake: ['Rake', -30, 30, 1, 'mm'],
  frontTrack: ['Front track', -30, 200, 2, 'mm'],
  rearTrack: ['Rear track', -30, 200, 2, 'mm'],
  frontCamber: ['Front camber', -9, 3, 0.5, '°'],
  rearCamber: ['Rear camber', -9, 3, 0.5, '°'],
};
export const factory = Object.fromEntries(
  [...Object.keys(choices), ...Object.keys(stance)].map((k) => [k, 0]),
);
Object.assign(factory, { color: '#ffb300', caliper: '#ff8700', rimColor: '#d7d9e0', ambient: '#2f7dff', upholstery: '#232326' });
export const kits = [
  ['Factory', {}],
  [
    'Rocket Bunny inspired',
    {
      hood: 1,
      front: 1,
      rear: 1,
      fenders: 1,
      skirts: 1,
      diffuser: 1,
      splitter: 1,
      mirrors: 1,
      headlights: 1,
      taillights: 1,
      spoiler: 1,
      frontRim: 1,
      rearRim: 1,
      tires: 3,
      rimColor: '#d4a769',
      height: -26,
      frontTrack: 128,
      rearTrack: 142,
      frontCamber: -3,
      rearCamber: -4,
    },
  ],
  [
    'Liberty Walk inspired',
    {
      hood: 2,
      front: 2,
      rear: 2,
      fenders: 2,
      skirts: 2,
      diffuser: 2,
      splitter: 2,
      mirrors: 2,
      headlights: 2,
      taillights: 2,
      spoiler: 2,
      frontRim: 2,
      rearRim: 2,
      tires: 1,
      rimColor: '#98a5af',
      caliper: '#e1281f',
      height: -22,
      rake: 14,
      frontTrack: 176,
      rearTrack: 188,
      frontCamber: -3,
      rearCamber: -2,
    },
  ],
  [
    'Harbor Special',
    {
      hood: 1,
      front: 2,
      rear: 3,
      fenders: 2,
      skirts: 2,
      diffuser: 2,
      splitter: 2,
      mirrors: 2,
      headlights: 1,
      taillights: 1,
      spoiler: 2,
      frontRim: 3,
      rearRim: 3,
      tires: 2,
      rimColor: '#f0ece0',
      caliper: '#81ff53',
      height: -18,
      rake: 22,
      frontTrack: 176,
      rearTrack: 184,
      frontCamber: -2,
      rearCamber: -3,
    },
  ],
];
export function readBuild(data) {
  const build = { ...factory };
  for (const [k, v] of Object.entries(data || {})) {
    if (Object.hasOwn(choices, k) && Number.isInteger(v) && v >= 0 && v < choices[k].length - 1) build[k] = v;
    if (Object.hasOwn(stance, k) && Number.isFinite(v))
      build[k] = T.MathUtils.clamp(v, stance[k][1], stance[k][2]);
    if (['color', 'caliper', 'rimColor', 'ambient', 'upholstery'].includes(k) && /^#[a-f0-9]{6}$/i.test(v)) build[k] = v;
  }
  return build;
}

// Index offsets in the bundled GLB in OBJ group order. Each span ends
// immediately before the first triangle of the next part.
const panels = {
  Badge: [
    ['front', 0, 954],
    ['rear', 1422, 1494],
  ],
  Trim: [
    ['front', 0, 1461],
    ['rear', 30720, 32136],
  ],
  Paint: [
    ['front', 0, 21204],
    ['hood', 21204, 26790],
    ['mirrors', 26790, 33264],
    ['rear', 82815, 91155],
  ],
  Carbon: [
    ['splitter', 0, 2370],
    ['spoiler', 2370, 9390],
  ],
  Reflector: [
    ['front', 0, 1272],
    ['rear', 1272, 2928],
  ],
  Detail: [['front', 0, 1242]],
  Plastic: [
    ['front', 0, 37113],
    ['rear', 40515, 85734],
  ],
  Silver: [
    ['spoiler', 0, 354],
    ['mirrors', 5274, 5652],
  ],
};
const doorPanels = { Paint: [['mirrors', 0, 6492]], Silver: [['mirrors', 0, 351]] };
function panelFilter(model) {
  const filters = [],
    profiles = [];
  for (const [node, table] of [
    ['Chassis', panels],
    ['DriverDoor', doorPanels],
  ]) {
    model.getObjectByName(node).traverse((o) => {
      const spans = table[o.material?.name];
      if (!spans) return;
      const geometry = o.geometry,
        index = geometry.index,
        original = index.array.slice();
      // Retain the OEM mounting edges. Stretch the lower fascia, grille and
      // trim together to shape the street and circuit bumper profiles.
      for (const [part, start, end] of spans) {
        if (part !== 'front' && part !== 'rear') continue;
        const positions = geometry.attributes.position;
        const vertices = Array.from(new Set(original.subarray(start, end)));
        const source = vertices.map((i) => new T.Vector3().fromBufferAttribute(positions, i));
        let profile = 0;
        profiles.push((build) => {
          const next = build[part] === 3 ? 0 : build[part];
          if (profile === next) return;
          profile = next;
          vertices.forEach((id, k) => {
            const { x, y, z } = source[k],
              front = part === 'front';
            const weight =
              T.MathUtils.smoothstep(Math.abs(z), 1.55, 2.05) *
              (1 - T.MathUtils.smoothstep(y, front ? 0.27 : 0.4, front ? 0.51 : 0.705));
            const depth = (next === 2 ? 0.092 : next === 1 ? 0.042 : 0) * weight;
            positions.setXYZ(
              id,
              x * (1 + depth * 0.48),
              y - depth * 0.17,
              z + (front ? -depth : depth * 0.64),
            );
          });
          positions.needsUpdate = true;
        });
      }
      let last = 0;
      filters.push((hidden) => {
        const mask = spans.reduce((n, [part], i) => (hidden[part] ? n | (1 << i) : n), 0);
        if (mask === last) return;
        last = mask;
        let cursor = 0,
          count = 0;
        for (const [part, start, end] of spans) {
          if (!hidden[part]) continue;
          index.array.set(original.subarray(cursor, start), count);
          count += start - cursor;
          cursor = end;
        }
        index.array.set(original.subarray(cursor), count);
        geometry.setDrawRange(0, count + original.length - cursor);
        index.needsUpdate = true;
      });
    });
  }
  return (build) => {
    const hidden = {
      front: build.front === 3,
      rear: build.rear === 3,
      hood: build.hood === 3 || build.hood === 1,
      mirrors: build.mirrors,
      splitter: build.splitter || build.front === 3,
      spoiler: build.spoiler,
    };
    for (const update of filters) update(hidden);
    for (const update of profiles) update(build);
  };
}

const standard = (color, metalness = 0.45, roughness = 0.32) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide });
const vector = (p) => new T.Vector3(...p);
function batch(parent, visible) {
  const groups = new Map();
  function add(m, g) {
    if (!groups.has(m)) groups.set(m, []);
    groups.get(m).push(g.index ? g.toNonIndexed() : g);
  }
  function box(m, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    add(m, new T.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z));
  }
  function bar(m, a, b, r) {
    const start = vector(a),
      end = vector(b),
      delta = end.clone().sub(start),
      mid = start.lerp(end, 0.5);
    add(
      m,
      new T.CylinderGeometry(r, r, delta.length(), 10)
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()))
        .translate(...mid.toArray()),
    );
  }
  // Join cross sections to form a swept panel.
  function strip(m, sections) {
    const coords = [];
    for (let i = 1; i < sections.length; i++)
      for (let j = 1; j < sections[i].length; j++) {
        const a = sections[i - 1],
          b = sections[i];
        coords.push(...a[j - 1], ...a[j], ...b[j], ...a[j - 1], ...b[j], ...b[j - 1]);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array((coords.length / 3) * 2), 2));
    g.computeVertexNormals();
    // Average adjacent cross-section normals along each curved arch.
    if (sections.length > 20) {
      const n = g.attributes.normal,
        stride = (sections[0].length - 1) * 6;
      for (let i = stride; i < n.count; i += 6) {
        for (const [a, b] of [
          [i, i - stride + 5],
          [i + 1, i - stride + 2],
        ]) {
          const avg = new T.Vector3()
            .fromBufferAttribute(n, a)
            .add(new T.Vector3().fromBufferAttribute(n, b))
            .normalize();
          n.setXYZ(a, avg.x, avg.y, avg.z);
          n.setXYZ(b, avg.x, avg.y, avg.z);
          if (a === i) n.setXYZ(a + 3, avg.x, avg.y, avg.z);
          else n.setXYZ(b + 2, avg.x, avg.y, avg.z);
        }
      }
    }
    add(m, g);
  }
  function end() {
    for (const [m, parts] of groups) {
      const mesh = new T.Mesh(mergeGeometries(parts), m);
      mesh.castShadow = !m.isMeshBasicMaterial;
      parent.add(mesh);
      visible.push(mesh);
    }
    groups.clear();
  }
  return { box, bar, strip, add, end };
}

export function shell(model, build, materials, extras) {
  const { paint, carbon, metal, black, red, ice, amber } = materials;
  const { box, bar, strip, add, end } = batch(model, extras);
  const { front, rear, hood, fenders, skirts, diffuser, splitter, mirrors, headlights, taillights, spoiler } =
    build;
  if (front === 3) {
    box(black, 0, 0.32, -1.939, 1.35, 0.32, 0.17);
    for (let n = 0; n < 16; n++) box(metal, 0, 0.195 + 0.016 * n, -2.031, 1.26, 0.005, 0.018);
    bar(metal, [-0.77, 0.376, -2.066], [0.77, 0.376, -2.066], 0.033);
    box(carbon, 0, 0.49, -1.89, 1.24, 0.046, 0.13);
    for (const x of [-0.556, -0.51, 0.51, 0.556]) box(black, x, 0.335, -2.043, 0.018, 0.287, 0.021);
    for (const x of [-0.46, 0.46]) {
      box(metal, x, 0.371, -2.066, 0.083, 0.108, 0.084);
      for (const y of [0.347, 0.395]) bar(black, [x, y, -2.106], [x, y, -2.119], 0.011);
    }
    box(metal, 0, 0.463, -1.975, 0.117, 0.063, 0.042);
  }
  if (hood === 3) {
    box(black, 0, 0.44, -1.57, 1.24, 0.12, 0.84, 0.23);
    box(carbon, 0, 0.51, -1.55, 0.68, 0.14, 0.48, 0.23);
    box(metal, 0, 0.613, -1.55, 0.54, 0.028, 0.36, 0.23);
    box(black, 0, 0.611, -1.423, 0.73, 0.108, 0.24, 0.219);
    for (let j = -5; j <= 5; j++) box(black, j * 0.042, 0.637, -1.55, 0.022, 0.018, 0.325, 0.23);
    bar(metal, [-0.62, 0.674, -1.4], [0.62, 0.674, -1.4], 0.021);
  }
  if (spoiler === 2) {
    box(carbon, 0, 1.282, 2.12, 2.16, 0.047, 0.31, -0.17);
    box(paint, 0, 1.326, 2.27, 2.16, 0.039, 0.042);
  }
  if (taillights === 2) bar(red, [-0.405, 0.837, 2.131], [0.405, 0.837, 2.131], 0.012);
  for (const s of [-1, 1]) {
    const p = (x, y, z) => [s * x, y, z];
    if (front === 3) {
      bar(metal, p(0.77, 0.376, -2.066), p(0.89, 0.37, -1.69), 0.033);
      bar(carbon, p(0.38, 0.37, -2.066), p(0.59, 0.222, -1.85), 0.031);
      bar(metal, p(0.54, 0.38, -2.066), p(0.54, 0.164, -1.73), 0.018);
      box(black, s * 0.734, 0.31, -1.749, 0.26, 0.32, 0.24, 0, -s * 0.42);
      for (let k = 0; k < 10; k++)
        box(metal, s * 0.734, 0.19 + 0.024 * k, -1.88, 0.23, 0.008, 0.017, 0, -s * 0.42);
    }
    if (hood === 3) {
      box(carbon, s * 0.477, 0.562, -1.515, 0.21, 0.175, 0.455, 0.24);
      bar(metal, p(0.42, 0.66, -1.38), p(0.335, 0.502, -1.93), 0.016);
      add(metal, new T.CylinderGeometry(0.078, 0.09, 0.075, 18).translate(...p(0.48, 0.664, -1.422)));
      box(amber, s * 0.48, 0.706, -1.422, 0.084, 0.015, 0.084);
    } else if (hood) {
      if (hood === 1) {
        for (let k = 0; k < 5; k++) {
          const z = -1.82 + k * 0.073;
          box(metal, s * (0.242 + k * 0.013), 0.664 + k * 0.025, z, 0.205, 0.029, 0.067, 0.47, -s * 0.13);
        }
      } else {
        // Raised, tapered scoop with a dark inlet and two recessed vanes.
        strip(
          paint,
          [
            [-1.82, 0.625, 0.736, 0.121],
            [-1.67, 0.67, 0.749, 0.113],
            [-1.42, 0.762, 0.79, 0.084],
          ].map(([z, base, top, w]) => [
            p(0.27 - w, base, z),
            p(0.27 - w * 0.77, top, z),
            p(0.27 + w * 0.77, top, z),
            p(0.27 + w, base, z),
          ]),
        );
        box(black, s * 0.27, 0.681, -1.81, 0.187, 0.105, 0.023);
        for (const y of [0.681, 0.71]) box(carbon, s * 0.27, y, -1.824, 0.181, 0.008, 0.019);
      }
    }
    if (front === 1 || front === 2) {
      const race = front === 2;
      strip(
        paint,
        [
          [0, -2.24],
          [0.37, -2.205],
          [0.75, -2.025],
          [0.98, -1.69],
          [0.963, -1.52],
        ].map(([x, z]) => [
          p(x, 0.233, z + 0.039),
          p(x, 0.181, z - 0.027),
          p(x, 0.131, z - 0.023),
          p(x, 0.139, z + 0.131),
        ]),
      );
      for (let n = 0; n < (race ? 3 : 1); n++)
        box(carbon, s * 0.875, 0.256 + n * 0.069, -1.836, 0.142, 0.023, 0.42, -0.22, -s * 0.47);
      if (race) bar(paint, p(0.29, 0.18, -2.21), p(0.425, 0.391, -2.097), 0.027);
    }
    if ((splitter === 1 || splitter === 2) && front !== 3) {
      const race = splitter === 2;
      strip(
        carbon,
        [
          [0, -2.32],
          [0.45, -2.287],
          [0.84, -2.1],
          [1.008, -1.866],
          [1.013, -1.535],
        ].map(([x, z]) => [
          p(x * 0.85, 0.155, z + 0.298),
          p(x, 0.151, z),
          p(x, 0.115, z),
          p(x * 0.85, 0.115, z + 0.298),
        ]),
      );
      if (race) {
        bar(metal, p(0.462, 0.142, -2.268), p(0.525, 0.437, -2.027), 0.009);
        box(paint, s * 0.991, 0.208, -1.74, 0.028, 0.143, 0.39, -0.18);
      }
    }
    for (const z of [-1.16, 1.458]) {
      if (!fenders) continue;
      const wide = fenders === 2,
        width = wide ? 1.083 : 1.046;
      const sections = [];
      for (let i = 0; i <= 36; i++) {
        const a = -0.397 + (i * (Math.PI + 0.794)) / 36,
          c = Math.cos(a),
          h = Math.sin(a);
        const r = (x, r) => p(x, 0.352 + h * r, z + c * r);
        sections.push([r(0.875, 0.454), r(0.965, 0.433), r(width, 0.397), r(width, 0.375), r(0.927, 0.373)]);
        if (!wide && i % 4 === 2) add(metal, new T.SphereGeometry(0.009, 8, 6).translate(...r(1.024, 0.409)));
      }
      strip(paint, sections);
      if (wide)
        strip(
          carbon,
          sections.map((row) => [
            [row[2][0] + s * 0.002, ...row[2].slice(1)],
            [row[3][0] + s * 0.002, ...row[3].slice(1)],
          ]),
        );
    }
    if (skirts) {
      const x = skirts === 2 ? 1.085 : 1.033;
      strip(
        carbon,
        [
          [0.98, -0.79],
          [x, -0.61],
          [x, 0.779],
          [1.046, 1.09],
        ].map(([w, z]) => [p(0.871, 0.194, z), p(w, 0.157, z), p(w, 0.111, z), p(0.87, 0.118, z)]),
      );
      box(paint, s * (x - 0.01), 0.151, 0.075, 0.028, 0.038, 1.435);
      if (skirts === 2) box(paint, s * 1.06, 0.228, 0.885, 0.046, 0.205, 0.286, -0.47);
    }
    if (rear === 1 || rear === 2) {
      strip(
        paint,
        [
          [0.23, 2.23],
          [0.51, 2.193],
          [0.803, 2.102],
          [0.945, 1.94],
        ].map(([x, z]) => [
          p(x, 0.503, z - 0.073),
          p(x, 0.474, z),
          p(x, 0.426, z + 0.012),
          p(x, 0.4, z - 0.068),
        ]),
      );
      box(carbon, s * 0.744, 0.611, 2.08, 0.421, 0.226, 0.043, 0, s * 0.57);
      for (let k = 0; k < (rear === 2 ? 4 : 2); k++)
        box(paint, s * 0.74, 0.548 + k * 0.042, 2.109, 0.409, 0.018, 0.065, 0, s * 0.57);
      if (rear === 2) box(paint, s * 0.926, 0.341, 1.978, 0.095, 0.33, 0.203, -0.22);
    }
    if (diffuser) {
      box(carbon, s * 0.473, 0.192, 2.061, 0.95, 0.052, 0.52, -0.21);
      for (let k = 0; k < (diffuser === 1 ? 2 : 4); k++)
        box(
          carbon,
          s * (0.127 + k * (diffuser === 1 ? 0.51 : 0.225)),
          0.192,
          2.126,
          0.025,
          0.17,
          0.531,
          -0.146,
        );
      box(paint, s * 0.945, 0.207, 2.093, 0.036, 0.128, 0.429, -0.18);
      if (rear === 3) bar(metal, p(0.875, 0.212, 2.205), p(0.695, 0.658, 2.049), 0.013);
    }
    if (spoiler === 1)
      strip(
        paint,
        [
          [0, 2.164],
          [0.39, 2.137],
          [0.74, 1.984],
          [0.872, 1.837],
        ].map(([x, z]) => [
          p(x, 0.887, z - 0.177),
          p(x, 0.982, z + 0.017),
          p(x, 0.971, z + 0.048),
          p(x, 0.868, z - 0.012),
        ]),
      );
    if (spoiler === 2) {
      box(carbon, s * 0.422, 1.076, 2.017, 0.053, 0.47, 0.114, 0.32);
      box(paint, s * 1.081, 1.286, 2.117, 0.032, 0.2, 0.4, -0.17);
      bar(metal, p(0.28, 0.906, 2.11), p(0.411, 1.22, 2.066), 0.013);
    }
    if (headlights) {
      const m = headlights === 1 ? amber : ice;
      for (let k = 0; k < 2; k++) {
        bar(
          m,
          p(0.53, 0.534 + k * 0.042, -1.963 + k * 0.046),
          p(0.71, 0.57 + k * 0.041, -1.835 + k * 0.036),
          0.009,
        );
        bar(
          m,
          p(0.71, 0.57 + k * 0.041, -1.835 + k * 0.036),
          p(0.788, 0.637 + k * 0.023, -1.641 + k * 0.025),
          0.009,
        );
      }
    }
    if (taillights === 1)
      for (let k = 0; k < 3; k++) {
        const x = 0.456 + k * 0.109;
        bar(red, p(x, 0.752, 2.093 - k * 0.043), p(x + 0.071, 0.833, 2.069 - k * 0.043), 0.015);
      }
    if (taillights === 2) bar(red, p(0.403, 0.837, 2.131), p(0.794, 0.79, 1.977), 0.012);
    if (mirrors === 1 || mirrors === 2) {
      const mirror = batch(s < 0 ? model.getObjectByName('DriverDoor') : model, extras);
      const y = mirrors === 1 ? 0.825 : 0.929;
      mirror.bar(carbon, p(0.856, 0.717, -0.569), p(1.001, y, -0.543), 0.015);
      mirror.add(
        mirrors === 1 ? carbon : paint,
        new T.SphereGeometry(1, 20, 10).scale(0.129, 0.055, 0.059).translate(...p(1.046, y, -0.531)),
      );
      mirror.add(
        metal,
        new T.SphereGeometry(1, 20, 8).scale(0.103, 0.044, 0.01).translate(...p(1.046, y, -0.493)),
      );
      mirror.end();
    }
  }
  end();
}

function lettering(brand) {
  const map = canvasMap(512, 512, (c) => {
    c.translate(256, 256);
    c.fillStyle = '#eee8d7';
    c.font = 'italic 900 26px Arial';
    c.textAlign = 'center';
    const step = 0.094;
    for (let k = 0; k < 2; k++) {
      c.save();
      c.rotate(k * Math.PI - (step * (brand.length - 1)) / 2);
      for (const ch of brand.toUpperCase()) {
        c.fillText(ch, 0, -218);
        c.rotate(step);
      }
      c.restore();
    }
  });
  return new T.MeshBasicMaterial({ map, alphaTest: 0.35, side: T.DoubleSide });
}

export function wheelStyle(item, design, brand, materials, extras) {
  const { wheel, side } = item,
    { rim, carbon, metal } = materials;
  const { box, add, bar, end } = batch(wheel, extras);
  const x = side * 0.102;
  if (design) {
    add(rim, new T.TorusGeometry(0.252, 0.014, 9, 56).rotateY(Math.PI / 2).translate(x, 0, 0));
    add(carbon, new T.CylinderGeometry(0.253, 0.253, 0.188, 56, 1, true).rotateZ(Math.PI / 2));
    add(rim, new T.CylinderGeometry(0.069, 0.069, 0.052, 32).rotateZ(Math.PI / 2).translate(x * 0.71, 0, 0));
    const n = design === 1 ? 5 : design === 2 ? 10 : 20;
    const point = (d, r, a) => [d * side, r * Math.sin(a), r * Math.cos(a)];
    for (let k = 0; k < n; k++) {
      const a = (k * 2 * Math.PI) / n;
      if (design === 2) {
        for (const sign of [-1, 1])
          bar(rim, point(0.078, 0.055, a), point(0.104, 0.251, a + sign * 0.11), 0.011);
      } else {
        const fan = design === 3;
        add(
          rim,
          new T.BoxGeometry(0.037, fan ? 0.043 : 0.053, 0.219)
            .rotateZ(fan ? side * 0.52 : 0)
            .rotateY(-side * 0.16)
            .rotateX(fan ? 0.28 : 0.117)
            .translate(0.091 * side, 0, 0.155)
            .rotateX(a),
        );
      }
    }
    for (let k = 0; k < 5; k++)
      add(
        metal,
        new T.CylinderGeometry(0.009, 0.009, 0.018, 6)
          .rotateZ(Math.PI / 2)
          .translate(...point(0.105, 0.045, k * 1.257)),
      );
    box(carbon, x, 0, 0, 0.012, 0.04, 0.04);
  }
  if (brand)
    add(brand, new T.PlaneGeometry(0.691, 0.691).rotateY((side * Math.PI) / 2).translate(0.116 * side, 0, 0));
  end();
}

let labelCache;
export const tireLabels = () => (labelCache ??= choices.tires.slice(2).map(lettering));

export function workshop(model, wheels, plate, hardware, head, tail, lamp) {
  const materials = {
    paint: carPaint(new T.MeshPhysicalMaterial({ side: T.DoubleSide })),
    carbon: standard(0x252b35, 0.39, 0.3),
    metal: standard(0xb2bac5, 0.67),
    black: standard(0x12171d, 0.11, 0.67),
    rim: standard(0xd7d9e0, 0.63, 0.23),
    red: tail,
    ice: new T.MeshBasicMaterial({ color: new T.Color(1.2, 3.2, 5) }),
    amber: new T.MeshBasicMaterial({ color: new T.Color(4, 0.98, 0.045) }),
  };
  const paints = [],
    calipers = [],
    lights = [];
  let hood;
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material.name === 'Paint') {
      paints.push(o.material);
      if (o.parent.name === 'Chassis') {
        const geometry = o.geometry.clone();
        geometry.setIndex(new T.BufferAttribute(geometry.index.array.slice(21204, 26790), 1));
        hood = new T.Mesh(geometry, materials.carbon);
        hood.castShadow = true;
      }
    }
    if (o.material.name === 'Caliper') calipers.push(o.material);
    if (o.material === head || o.material === tail) lights.push(o);
  });
  model.add(hood);
  const filter = panelFilter(model);
  const extras = [],
    base = model.position.clone();
  const labels = tireLabels();
  for (const item of wheels) {
    item.home = item.hub.position.clone();
    item.side = Math.sign(item.home.x);
    item.rims = [];
    item.wheel.traverse((o) => {
      if (o.material?.name === 'Rim') item.rims.push(o);
    });
    item.hub.rotation.order = 'XYZ';
  }
  let lastParts = '';
  return (build) => {
    const { color, rear, rake, height } = build;
    for (const m of [...paints, materials.paint]) m.color.set(color);
    // The source paint glows faintly orange, which tinted every other colour.
    for (const m of paints) m.emissive.set(color).multiplyScalar(0.09);
    for (const m of calipers) m.color.set(build.caliper);
    materials.rim.color.set(build.rimColor);
    filter(build);
    hood.visible = build.hood === 1;
    hardware.visible = rear === 3;
    plate.visible = rear !== 3;
    lamp.color.set([0xfff3da, 0xffbc67, 0xbde8ff][build.headlights]);
    for (const o of lights) o.visible = o.material === head ? !build.headlights : build.taillights % 3 === 0;
    const style = Object.keys(choices)
      .map((k) => build[k])
      .join(',');
    const rebuild = style !== lastParts;
    if (rebuild) {
      for (const mesh of extras) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      extras.length = 0;
      shell(model, build, materials, extras);
      lastParts = style;
    }
    // Pitch the sprung body about the midpoint. Undo it on the hubs to keep
    // the tires on the road, and keep steering and axle spin independent.
    model.rotation.x = -Math.atan(rake / 2618);
    model.position.y = base.y + height * 0.001;
    for (const item of wheels) {
      const { front, hub, home, side, rims } = item;
      const design = front ? build.frontRim : build.rearRim;
      for (const mesh of rims) {
        mesh.visible = design === 0;
        mesh.material.color.set(build.rimColor);
      }
      if (rebuild) wheelStyle(item, design, labels[build.tires - 1], materials, extras);
      const camber = T.MathUtils.degToRad(front ? build.frontCamber : build.rearCamber);
      hub.position.copy(home);
      hub.position.x += side * (front ? build.frontTrack : build.rearTrack) * 0.0005;
      hub.position.y += 0.084 * Math.abs(Math.sin(camber)) + 0.35 * (Math.cos(camber) - 1) - height * 0.001;
      hub.position.applyAxisAngle(new T.Vector3(1, 0, 0), -model.rotation.x);
      hub.rotation.x = -model.rotation.x;
      hub.rotation.z = -side * camber;
    }
  };
}
