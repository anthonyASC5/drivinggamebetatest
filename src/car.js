import { lightingFixtures } from './graphics.js';
import { catalog, streetCar } from './systems/Fleet.js';
import { tuner } from './Tuner.js';
import { cutter, deletable } from './Deletes.js';
import { cockpit, furnished } from './Cockpit.js';
import { factory, readBuild, workshop } from './Customs.js';
import { lampMaterial, tyreRubber, vehicleFinish } from './Surfaces.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { persist } from './systems/Pace.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasMap } from './world.js';

// Asset integration. Export in metres with Y up and forward along -Z.
const MODEL = {
  url: 'assets/cars/huracan.glb',
  label: '2014 Lamborghini Huracán LP 610-4',
  scale: 1,
  yaw: 0,
  wheels: ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'],
  transcoder: 'assets/basis/',
};
const { sin, cos, abs, exp, min, max } = Math;
const black = () => new T.MeshStandardMaterial({ color: 0x0a0c12, roughness: 0.42, metalness: 0.38 });
function paintMaterial() {
  return new T.MeshPhysicalMaterial({
    color: 0xffb300,
    emissive: 0xff9f00,
    emissiveIntensity: 0.26,
    roughness: 0.26,
    metalness: 0.36,
    clearcoat: 0.75,
    clearcoatRoughness: 0.15,
    envMapIntensity: 0.7,
    side: T.DoubleSide,
  });
}
function glassMaterial() {
  return new T.MeshPhysicalMaterial({
    color: 0x233246,
    roughness: 0.095,
    metalness: 0.48,
    clearcoat: 1,
    thickness: 0.032,
    attenuationDistance: 0.045,
    attenuationColor: new T.Color(0x53758e),
    side: T.DoubleSide,
  });
}
function plateMaterial() {
  return new T.MeshBasicMaterial({
    map: canvasMap(512, 128, (c) => {
      c.fillStyle = '#dce1e4';
      c.fillRect(0, 0, 512, 128);
      c.fillStyle = '#151a24';
      c.strokeStyle = '#151a24';
      c.lineWidth = 14;
      c.strokeRect(0, 0, 512, 128);
      c.font = 'bold italic 92px Arial';
      c.textAlign = 'center';
      c.fillText('DCD', 256, 98);
    }),
  });
}
function wedge(tail, head) {
  const body = new T.Group(),
    wheels = [],
    batches = new Map();
  const paint = paintMaterial(),
    glass = glassMaterial(),
    rubber = black(),
    carbon = black(),
    blackout = black();
  rubber.roughness = 0.87;
  carbon.color.setHex(0x252830);
  blackout.color.setHex(0x020305);
  const alloy = new T.MeshStandardMaterial({ color: 0x9facb8, metalness: 0.88, roughness: 0.24 });
  function add(m, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    g = g.index ? g.toNonIndexed() : g;
    if (!g.attributes.uv)
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    g.translate(x, y, z);
    if (!batches.has(m)) batches.set(m, []);
    batches.get(m).push(g);
  }
  function box(m, x, y, z, w, h, d, ...a) {
    add(m, new T.BoxGeometry(w, h, d), x, y, z, ...a);
  }
  function panel(m, ...points) {
    const g = new T.BufferGeometry().setFromPoints(points.map((p) => new T.Vector3(...p)));
    const index = [];
    for (let i = 1; i < points.length - 1; i++) index.push(0, i, i + 1);
    g.setIndex(index);
    g.computeVertexNormals();
    m.side = T.DoubleSide;
    add(m, g);
  }
  function bar(m, a, b, r) {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b);
    add(m, new T.TubeGeometry(new T.LineCurve3(from, to), 1, r, 8, false));
  }
  // Longitudinal stations: z, half-width, shoulder and belt heights.
  const rows = [
    [-2.35, 0.75, 0.405, 0.32],
    [-2.16, 0.94, 0.535, 0.42],
    [-1.83, 0.99, 0.726, 0.53],
    [-1.49, 1, 0.78, 0.55],
    [-1.1, 0.97, 0.725, 0.49],
    [-0.83, 0.96, 0.675, 0.46],
    [0.25, 0.95, 0.67, 0.41],
    [0.75, 1.01, 0.741, 0.48],
    [1.1, 1.04, 0.79, 0.53],
    [1.46, 1.055, 0.84, 0.54],
    [1.86, 1.04, 0.831, 0.53],
    [2.14, 1, 0.815, 0.48],
    [2.295, 0.875, 0.76, 0.47],
  ];
  for (let s of [-1, 1]) {
    const rings = rows.map(([z, w, h, l]) => [
      [0, h - 0.04, z],
      [s * w * 0.68, h - 0.022, z],
      [s * w * 0.89, h + 0.012, z],
      [s * w * 0.976, h - 0.018, z],
      [s * w, h - 0.086, z],
      [s * w * 0.97, l, z],
      [s * w * 0.94, 0.21, z],
      [s * w * 0.8, 0.147, z],
      [0, 0.147, z],
    ]);
    for (let i = 1; i < rings.length; i++)
      for (let j = 0; j < 8; j++) {
        const a = rings[i - 1],
          b = rings[i];
        panel(j === 7 ? carbon : paint, a[j], a[j + 1], b[j + 1], b[j]);
      }
    panel(paint, ...rings[0]);
    panel(paint, ...rings.at(-1));
    const p = (x, y, z) => [s * x, y, z];
    // Cabin, glass and flying buttresses
    panel(glass, p(0, 0.656, -1.03), p(0.84, 0.69, -0.94), p(0.665, 1.105, -0.158), p(0, 1.145, -0.18));
    panel(glass, p(0.852, 0.695, -0.89), p(0.68, 1.094, -0.14), p(0.7, 1.105, 0.59), p(0.862, 0.79, 1));
    panel(paint, p(0, 1.145, -0.18), p(0.668, 1.105, -0.16), p(0.705, 1.107, 0.61), p(0, 1.15, 0.65));
    panel(paint, p(0, 1.15, 0.65), p(0.705, 1.107, 0.61), p(0.68, 1.065, 0.755), p(0, 1.097, 0.76));
    panel(paint, p(0.69, 1.117, 0.52), p(0.89, 0.77, 0.96), p(0.955, 0.834, 1.84), p(0.67, 1.07, 0.754));
    panel(paint, p(0.67, 1.07, 0.754), p(0.955, 0.834, 1.84), p(0.63, 0.814, 2.03), p(0.556, 1.056, 0.74));
    panel(glass, p(0, 1.09, 0.742), p(0.57, 1.071, 0.73), p(0.69, 0.798, 2.02), p(0, 0.798, 2.025));
    bar(paint, p(0.855, 0.69, -0.94), p(0.665, 1.102, -0.15), 0.031);
    bar(carbon, p(0.69, 1.095, 0.565), p(0.733, 0.748, 0.565), 0.02);
    bar(carbon, p(0.88, 0.731, -0.61), p(1.073, 0.826, -0.63), 0.022);
    box(paint, s * 1.096, 0.847, -0.64, 0.2, 0.081, 0.125, 0.08, -s * 0.21);
    box(glass, s * 1.096, 0.842, -0.573, 0.181, 0.069, 0.018, 0, -s * 0.21);
    panel(carbon, p(0.837, 0.302, 2.341), p(1, 0.37, 2.151), p(0.952, 0.16, 2.162), p(0.849, 0.13, 2.339));
    panel(blackout, p(0.968, 0.31, 0.04), p(1.016, 0.67, 0.79), p(1.027, 0.42, 1.02), p(0.992, 0.29, 0.91));
    box(carbon, s * 0.973, 0.168, 0.02, 0.092, 0.064, 2.3);
    bar(head, p(0.52, 0.51, -2.205), p(0.873, 0.628, -2.013), 0.027);
    // Sculpted fascia, rear mesh and three forked LED strips per side
    panel(blackout, p(0.26, 0.68, 2.322), p(0.88, 0.68, 2.322), p(0.85, 0.521, 2.322), p(0.31, 0.521, 2.322));
    panel(blackout, p(0.88, 0.68, 2.322), p(0.988, 0.679, 2.15), p(0.928, 0.55, 2.26), p(0.85, 0.521, 2.322));
    panel(
      carbon,
      p(0.37, 0.495, 2.321),
      p(0.888, 0.505, 2.319),
      p(0.79, 0.324, 2.323),
      p(0.494, 0.325, 2.345),
    );
    for (let j = 0; j < 6; j++)
      bar(
        blackout,
        p(0.45 + j * 0.012, 0.475 - j * 0.022, 2.349),
        p(0.859 - j * 0.012, 0.475 - j * 0.022, 2.326),
        0.007,
      );
    for (let k = 0; k < 3; k++) {
      const x = 0.322 + k * 0.173,
        z = 2.339;
      bar(tail, p(x, 0.613, z), p(x + 0.088, 0.613, z), 0.013);
      bar(tail, p(x + 0.088, 0.613, z), p(x + 0.154, 0.654, z), 0.013);
      bar(tail, p(x + 0.088, 0.613, z), p(x + 0.154, 0.558, z), 0.013);
    }
    bar(tail, p(0.839, 0.653, 2.346), p(0.968, 0.652, 2.174), 0.01);
    panel(carbon, p(0, 0.317, 2.351), p(0.837, 0.302, 2.341), p(0.849, 0.13, 2.339), p(0, 0.131, 2.34));
    for (let j = 0; j < 4; j++)
      box(blackout, s * (0.27 + 0.136 * j), 0.205, 2.328, 0.024, 0.172, 0.153, -0.18);
    box(tail, s * 0.725, 0.317, 2.358, 0.158, 0.023, 0.021);
    for (let k = 0; k < 5; k++)
      box(blackout, s * 0.764, 0.871 - k * 0.008, 1.78 + k * 0.046, 0.146, 0.018, 0.031, 0.1, s * 0.09);
    bar(carbon, p(0.69, 1.111, 0.573), p(0.92, 0.845, 1.85), 0.006);
    bar(carbon, p(0.56, 1.079, 0.735), p(0.665, 0.813, 2.028), 0.012);
    bar(paint, p(0.987, 0.778, 1.093), p(1.018, 0.814, 1.88), 0.022);
    bar(blackout, p(0.88, 0.674, 2.312), p(0.957, 0.623, 2.226), 0.012);
    // Tires rotate about local X. Each wheel is batched separately.
    for (let z of [-1.45, 1.455]) {
      const hub = new T.Group(),
        wheel = new T.Group(),
        radius = z < 0 ? 0.335 : 0.355;
      hub.position.set(s * 0.917, radius, z);
      body.add(hub);
      hub.add(wheel);
      wheels.push({ hub, wheel, front: z < 0 });
      const mesh = (g, m, x) => {
        const obj = new T.Mesh(g, m);
        obj.rotation.z = Math.PI / 2;
        obj.position.x = x;
        wheel.add(obj);
        return obj;
      };
      mesh(new T.CylinderGeometry(radius, radius, 0.31, 64), rubber, 0);
      mesh(new T.TorusGeometry(radius * 0.76, 0.019, 12, 64).rotateX(Math.PI / 2), alloy, s * 0.158);
      mesh(new T.CylinderGeometry(0.226, 0.226, 0.016, 32), carbon, s * 0.16);
      for (let j = 0; j < 6; j++) {
        const spoke = mesh(new T.BoxGeometry(0.035, 0.019, 0.483), alloy, s * 0.177);
        spoke.rotation.order = 'XZY';
        spoke.rotation.x = (j * Math.PI) / 6;
      }
    }
  }
  for (let j = 0; j < 5; j++)
    box(carbon, 0, 1.046 - j * 0.05, 1.005 + j * 0.22, 1.18 + 0.042 * j, 0.035, 0.119, 0.21);
  box(paint, 0, 0.78, 2.136, 1.62, 0.075, 0.31, 0.055);
  box(carbon, 0, 0.798, 2.276, 1.65, 0.021, 0.087);
  box(blackout, 0, 0.602, 2.312, 0.66, 0.145, 0.045);
  const badge = new T.MeshBasicMaterial({
    map: canvasMap(512, 100, (c) => {
      c.fillStyle = '#070809';
      c.fillRect(0, 0, 512, 100);
      c.font = 'italic bold 78px Georgia';
      c.textAlign = 'center';
      c.fillStyle = '#e8e8de';
      c.fillText('V12', 256, 79);
    }),
  });
  box(badge, 0, 0.61, 2.34, 0.356, 0.071, 0.011);
  box(tail, 0, 0.789, 2.325, 0.59, 0.009, 0.009);
  box(blackout, 0, 0.455, 2.321, 0.55, 0.166, 0.052);
  box(plateMaterial(), 0, 0.455, 2.35, 0.46, 0.119, 0.02);
  box(alloy, 0, 0.237, 2.391, 0.398, 0.131, 0.088);
  box(blackout, 0, 0.237, 2.406, 0.366, 0.104, 0.087);
  for (let s of [-1, 0, 1]) box(carbon, s * 0.09, 0.236, 2.453, 0.012, 0.092, 0.014);
  for (const [mat, parts] of batches) {
    const obj = new T.Mesh(mergeGeometries(parts), mat);
    obj.castShadow = true;
    body.add(obj);
    parts.forEach((g) => g.dispose());
  }
  return { body, wheels };
}

export function disposeObject(root) {
  const resources = new Set();
  root.traverse((o) => {
    if (o.isInstancedMesh) resources.add(o);
    if (o.geometry) resources.add(o.geometry);
    if (o.material)
      for (const m of [o.material].flat()) {
        resources.add(m);
        for (const value of Object.values(m)) if (value?.isTexture) resources.add(value);
      }
  });
  resources.forEach((a) => a.dispose());
}

// The source chassis has no exposed rear hardware behind the bumper.
function rearHardware() {
  const pieces = [];
  for (const side of [-1, 1]) {
    const tube = new T.CatmullRomCurve3([
      new T.Vector3(side * 0.71, 0.354, 2.026),
      new T.Vector3(side * 0.56, 0.375, 1.997),
      new T.Vector3(side * 0.43, 0.492, 2.055),
      new T.Vector3(side * 0.29, 0.51, 2.053),
    ]);
    pieces.push(new T.TubeGeometry(tube, 18, 0.052, 10).toNonIndexed());
    pieces.push(
      new T.CylinderGeometry(0.11, 0.11, 0.46, 24)
        .rotateZ(Math.PI / 2)
        .translate(side * 0.28, 0.51, 2.025)
        .toNonIndexed(),
    );
    for (const x of [0.117, 0.39])
      pieces.push(
        new T.TorusGeometry(0.111, 0.009, 6, 24)
          .rotateY(Math.PI / 2)
          .translate(side * x, 0.51, 2.025)
          .toNonIndexed(),
      );
    pieces.push(
      new T.BoxGeometry(0.032, 0.032, 0.58)
        .rotateY(side * 1.11)
        .translate(side * 0.49, 0.305, 2.02)
        .toNonIndexed(),
    );
  }
  pieces.push(new T.BoxGeometry(1.56, 0.05, 0.06).translate(0, 0.655, 2.08).toNonIndexed());
  const mesh = new T.Mesh(
    mergeGeometries(pieces),
    new T.MeshStandardMaterial({ color: 0xada69b, roughness: 0.34, metalness: 0.72 }),
  );
  mesh.name = 'Exposed exhaust';
  return mesh;
}

export function makeCar(scene, camera, boxes, maps) {
  const root = new T.Group();
  scene.add(root);
  const tail = lampMaterial(new T.MeshBasicMaterial({ color: new T.Color(3.4, 0.001, 0.001) }), true),
    head = lampMaterial(new T.MeshBasicMaterial({ color: new T.Color(4, 5, 6) }), false);
  const stopStrip = new T.MeshBasicMaterial({ color: 0x590606 });
  const reverse = new T.MeshBasicMaterial({ color: 0x9fa6af });
  const exhaust = new T.Vector3(0, 0.237, 2.44);
  let { body, wheels } = wedge(tail, head);
  root.add(body);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.75, 7.4),
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: canvasMap(128, 128, (c) => {
        c.fillStyle = '#000';
        c.filter = 'blur(6px)';
        c.fillRect(30, 24, 68, 80);
        c.filter = 'none';
        const g = c.createRadialGradient(64, 64, 8, 64, 64, 64);
        g.addColorStop(0, '#000f');
        g.addColorStop(0.52, '#000d');
        g.addColorStop(1, '#0000');
        c.fillStyle = g;
        c.fillRect(0, 0, 128, 128);
      }),
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.028;
  shadow.layers.set(1);
  root.add(shadow);
  const lamp = lightingFixtures.headlamp();
  lamp.position.set(0, 0.69, -2.37);
  lamp.target.position.set(0, -0.3, -13);
  root.add(lamp, lamp.target);
  const stop = lightingFixtures.brakeLamp();
  stop.position.set(0, 0.19, 2.95);
  root.add(stop);
  const state = {
    speed: 0,
    yaw: 0,
    steer: 0,
    brake: false,
    cameraView: 0,
    flare: 0,
    gas: false,
    hit: false,
    model: 'Procedural wedge',
    color: '#ffb300',
    bumper: true,
    build: { ...factory },
  };
  const curbs = boxes.filter((b) => b.curb),
    solids = boxes.filter((b) => !b.curb && !b.roof);
  const windows = [],
    builds = new Map();
  // Aftermarket exhausts are hollow, rolled-lip tips seated at the rear valance.
  const tips = new T.Group(),
    tip = new T.LatheGeometry(
      [[0.036, 0], [0.052, 0], [0.054, 0.13], [0.061, 0.152], [0.057, 0.166], [0.049, 0.158], [0.046, 0.13], [0.036, 0.02]].map((q) => new T.Vector2(...q)),
      28,
    ).rotateX(Math.PI / 2),
    alloys = [[0xc9ccd1, 0.95, 0.16], [0x15171a, 0.7, 0.34], [0x8f86b4, 0.95, 0.24]].map(([color, metalness, roughness]) => new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide }));
  root.add(tips);
  function fitExhaust({ exhaust: style, height }) {
    tips.clear();
    if (!style) return;
    const places = style === 1 ? [-1, 1] : style === 2 ? [-1.12, -0.86, 0.86, 1.12] : [-0.09, 0.09];
    for (const x of places) {
      const mesh = new T.Mesh(tip, alloys[style - 1]);
      mesh.scale.setScalar(style === 2 ? 0.86 : 1.12);
      mesh.position.set(style === 3 ? x : x * exhaust.x, exhaust.y + height * 0.001 - 0.02, dims.l - 0.09);
      mesh.layers.set(1);
      tips.add(mesh);
    }
  }
  // Performance stages are bought per model and last until the run ends.
  const stages = new Map(),
    stock = () => ({ engine: 0, turbo: 0, brakes: 0, tyres: 0 }),
    stage = () => stages.get(state.model) ?? stock();
  let tune,
    install,
    plate,
    hardware,
    paints = [];
  body.traverse((o) => {
    if (o.material?.isMeshPhysicalMaterial && o.material.clearcoat === 0.75) paints.push(o.material);
  });
  let shears = null;
  const shellHome = new T.Vector3();
  const paintOf = (model) => {
    let found;
    model.traverse((o) => (found ??= o.material?.name === 'Paint' ? o.material : undefined));
    return found;
  };
  function customize(build) {
    state.build = readBuild(build);
    state.color = state.build.color;
    state.bumper = state.build.rear !== 3;
    builds.set(state.model, state.build);
    // Mirrors leave with the doors, and a wing with the lid it was bolted to.
    const fitted = { ...state.build };
    if (deletable(state.model)) {
      if (fitted.doors) fitted.mirrors = 3;
      if (fitted.trunk) fitted.spoiler = 3;
    }
    const cut = alternate ? alternate.userData.cut : shears;
    const recut = cut?.prepare(state.build);
    if (alternate) tune?.(fitted);
    else if (install) install(fitted);
    else for (const paint of paints) paint.color.set(state.color);
    if (recut) {
      // Bodywork is cut on a level car, then goes back to its stance.
      const shell_ = alternate ? alternate.userData.body : body, { y } = shell_.position, { x } = shell_.rotation;
      shell_.rotation.x = 0;
      if (!alternate) shell_.position.copy(shellHome);
      else shell_.position.y = 0;
      cut.apply(state.build, alternate ? alternate.userData.paint : paintOf(body));
      shell_.rotation.x = x;
      shell_.position.y = y;
    }
    tail.userData.clear.value = +(state.build.taillights === 3);
    inside()?.style(state.build);
    fitExhaust(state.build);
  }
  const dims = { ...catalog.Audi };
  const pos = root.position,
    eye = new T.Vector3(),
    aim = new T.Vector3(),
    offset = new T.Vector3();
  function reset() {
    wide = orbit = velocityYaw = 0;
    // At the kerb outside the Mariner Hotel.
    pos.set(232.9, 0, -55);
    root.rotation.y = 0;
    Object.assign(state, {
      speed: 0,
      yaw: 0,
      steer: 0,
      gas: false,
      flare: 0,
      brake: false,
      hit: false,
    });
    for (const { wheel, rest, hub } of wheels) {
      wheel.rotation.x = rest || 0;
      hub.rotation.y = 0;
    }
    follow(1, true);
  }
  let orbit = 0,
    wide = 0,
    velocityYaw = 0;
  // On the highway the road itself answers for ground, walls and grip.
  let track = null;
  function follow(dt, snap = false, fov = 56) {
    const u = min(track ? 1.35 : 1, abs(state.speed) / 62),
      a = state.yaw + orbit - Math.max(-0.19, Math.min(0.19, (state.slip || 0) * 0.013));
    offset.set(sin(a), 0, cos(a));
    // Pull back and up for longer, taller vehicles.
    const extra = Math.max(0, dims.l - 2.2),
      tall = Math.max(0, dims.h - 1.45);
    if (state.cameraView === 3) {
      const seat = inside()?.eye.toArray() ?? dims.eye ?? [-dims.w * 0.4, dims.h * 0.77, dims.l > 3 ? -dims.l * 0.6 : 0.12];
      camera.position.set(...seat).applyQuaternion(root.quaternion).add(pos);
      camera.rotation.set(-0.035 + (track?.grade ?? 0), state.yaw + orbit, 0, 'YXZ');
      camera.fov = fov + 12;
      camera.updateProjectionMatrix();
      return;
    }
    // On the highway the first view sits low, just off the bumper.
    const low = !!track && state.cameraView === 0;
    const distance = (low ? 4.9 : state.cameraView === 1 ? 4 : state.cameraView === 2 ? 8 : 6.8) + wide * 3.8 + extra * 1.9 + tall * 0.5;
    eye.copy(pos).addScaledVector(offset, distance + u * (low ? 1.7 : 3.2));
    eye.y = pos.y + (low ? 0.92 : state.cameraView === 1 ? 1.4 : state.cameraView === 2 ? 6.8 : 2.3) + u * (low ? 0.1 : 0.33) + tall * (low ? 0.6 : 1.05);
    if (track) eye.y -= track.grade * distance;
    if (snap) camera.position.copy(eye);
    else camera.position.lerp(eye, 1 - exp(-10 * dt));
    // Keep lateral damping without accumulating longitudinal lag at speed.
    const arm = (camera.position.x - pos.x) * offset.x + (camera.position.z - pos.z) * offset.z;
    camera.position.addScaledVector(offset, distance + u * (low ? 1.7 : 3.2) - arm);
    // Clip the chase arm to the first expanded obstacle slab.
    const dx = camera.position.x - pos.x,
      dz = camera.position.z - pos.z;
    let t = 1;
    if (!track) for (const b of solids) {
      if (b.h < 1.1 || b.prop) continue;
      const x1 = (b.x0 - 0.18 - pos.x) / (dx || 1e-7),
        x2 = (b.x1 + 0.18 - pos.x) / (dx || 1e-7);
      const z1 = (b.z0 - 0.18 - pos.z) / (dz || 1e-7),
        z2 = (b.z1 + 0.18 - pos.z) / (dz || 1e-7);
      const entry = max(min(x1, x2), min(z1, z2));
      if (entry > 0 && entry < t && entry < min(max(x1, x2), max(z1, z2))) t = entry;
    }
    camera.position.x = pos.x + dx * t;
    camera.position.z = pos.z + dz * t;
    camera.position.y = max(camera.position.y, pos.y + 0.45 + (1 - t) * 3.4);
    aim.copy(pos).addScaledVector(offset, -(state.cameraView === 1 ? 5 : 4));
    aim.y = pos.y + (low ? 1.12 : state.cameraView === 1 ? 0.66 : 0.89) + tall * 0.62 + (track?.grade ?? 0) * 4;
    camera.lookAt(aim);
    const next = Math.min(100, fov + 9 + u * 17 + Math.max(0, 1.45 - camera.aspect) * 39);
    if (next !== camera.fov) {
      camera.fov = next;
      camera.updateProjectionMatrix();
    }
  }
  // What the bought stages add up to, shared by the physics and the garage meters.
  const figures = (n) => ({
    power: dims.power * (1 + n.turbo * 0.12 + n.engine * 0.05),
    topMph: dims.topMph * (1 + n.engine * 0.06),
    grip: dims.grip * (1 + n.tyres * 0.09),
    braking: 1 + n.brakes * 0.16,
  });
  function update(dt, keys) {
    const forward = keys.has('KeyW') || keys.has('ArrowUp'),
      back = keys.has('KeyS') || keys.has('ArrowDown');
    const steer =
      Number(keys.has('KeyA') || keys.has('ArrowLeft')) - Number(keys.has('KeyD') || keys.has('ArrowRight'));
    const looking = keys.has('ShiftLeft');
    wide = T.MathUtils.damp(wide, +looking, 6, dt);
    if (!looking) orbit = T.MathUtils.damp(orbit, 0, 9, dt);
    const hand = keys.has('Space'),
      tuned = figures(stage());
    let v = state.speed;
    if (state.gas && !forward && v > 10) state.flare = 0.22;
    state.flare = max(0, state.flare - dt);
    state.gas = forward;
    state.brake = hand || (back && v >= 0) || (forward && v < 0);
    // Use the speedometer gear bands for the progressive launch curve.
    v +=
      dt *
      ((forward ? (v < 0 ? 19 : v < 40 / 3.6 ? 5.6 : v < 80 / 3.6 ? 7.1 : v < 120 / 3.6 ? 8.4 : 11.8) * tuned.power : 0) -
        (back ? (v > 0 ? 21 * tuned.braking : 6.5) : 0));
    v -= Math.sign(v) * min(abs(v), dt * (0.72 + 0.00165 * v * v + (hand ? 6 : 0)));
    // On the highway some gearboxes let less of the engine through than others.
    if (track && forward && state.speed > 0 && v > state.speed) v = state.speed + (v - state.speed) * track.pull(state.speed / (tuned.topMph / 2.236936));
    v = T.MathUtils.clamp(v, -13, tuned.topMph / 2.236936);
    state.steer += (steer - state.steer) * (1 - exp(-9 * dt));
    if (track) {
      const m = track.move(dt, { v, yaw: state.yaw, course: velocityYaw }, { steer, hand, gas: forward, brake: back && v > 0, ax: (v - state.speed) / dt, grip: tuned.grip });
      state.slipAngle = Math.atan2(sin(m.yaw - m.course), cos(m.yaw - m.course));
      const r = track.resolve(pos.x - m.v * sin(m.course) * dt, pos.z - m.v * cos(m.course) * dt, m.yaw, m.v, m.course);
      velocityYaw = r.course;
      state.yaw = r.yaw;
      state.slip = sin(r.yaw - velocityYaw) * r.v;
      state.speed = r.v;
      state.hit = r.hit;
      dress(dt, r.v);
      return;
    }
    const turn = ((state.steer * v * 0.18) / (1 + abs(v) * 0.1)) * (hand ? 1.43 : 1),
      a = state.yaw + turn * dt;
    // Rear slip lets the chassis turn ahead of the direction of travel.
    if (abs(v) < 1) velocityYaw = a;
    const slip = Math.atan2(sin(a - velocityYaw), cos(a - velocityYaw));
    const sliding = abs(slip) > 0.21 && abs(v) > 7;
    const grip = (hand ? 1.05 : sliding ? 2.8 : 10) * tuned.grip;
    velocityYaw += slip * (1 - exp(-grip * dt));
    state.slipAngle = slip;
    const x = pos.x - v * sin(velocityYaw) * dt,
      z = pos.z - v * cos(velocityYaw) * dt;
    // Test both world and vehicle axes. A rotated car's empty AABB
    // corners should never catch a lamp, railing or building.
    const c = cos(a),
      si = sin(a),
      { w, l } = dims;
    const rx = abs(si) * l + abs(c) * w,
      rz = abs(c) * l + abs(si) * w;
    let knocked = false, rebound = 0.14;
    let hit = abs(x) + rx >= 299 || abs(z) + rz >= 299;
    for (const b of solids) {
      if (b.disabled || x + rx <= b.x0 || x - rx >= b.x1 || z + rz <= b.z0 || z - rz >= b.z1) continue;
      const bx = (b.x1 - b.x0) / 2,
        bz = (b.z1 - b.z0) / 2,
        dx = x - b.x0 - bx,
        dz = z - b.z0 - bz;
      if (
        abs(dx * c - dz * si) >= w + abs(c) * bx + abs(si) * bz ||
        abs(dx * si + dz * c) >= l + abs(si) * bx + abs(c) * bz
      )
        continue;
      if (b.topple && abs(v) > 2) {
        b.topple(-sin(velocityYaw)*Math.sign(v), -cos(velocityYaw)*Math.sign(v));
        v *= 0.82;
        knocked = true;
        continue;
      }
      if (b.bump) {
        b.bump(-v * sin(velocityYaw), -v * cos(velocityYaw));
        rebound = 0.29;
      }
      hit = true;
      break;
    }
    if (hit) v = abs(v) < 1 ? 0 : -rebound * v;
    else {
      const raised = curbs.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
      pos.set(x, T.MathUtils.damp(pos.y, raised ? 0.14 : 0, 26, dt), z);
      state.yaw = root.rotation.y = a;
    }
    state.slip = Math.sin(a - velocityYaw) * v;
    state.speed = v;
    state.hit = hit || knocked;
    dress(dt, v);
  }
  // Wheels and lamps follow whatever the physics decided.
  function dress(dt, v) {
    for (const { wheel, hub, front, radius = 0.35 } of alternate ? alternate.userData.wheels || [] : wheels) {
      wheel.rotation.x -= (v * dt) / radius;
      if (front) hub.rotation.y = state.steer * 0.4;
    }
    tail.color.r = state.brake ? 10 : 3.4;
    stopStrip.color.setRGB(state.brake ? 8 : 0.12, 0.003, 0.002);
    reverse.color.setScalar(v < -0.1 ? 4 : 0.21);
    stop.intensity = state.brake ? 2 : 0.18;
  }
  async function load(renderer, report) {
    try {
      report('Loading ' + MODEL.label);
      const [{ GLTFLoader }, { KTX2Loader }] = await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'),
        import('three/addons/loaders/KTX2Loader.js'),
      ]);
      const ktx = new KTX2Loader().setTranscoderPath(MODEL.transcoder).detectSupport(renderer);
      let model;
      try {
        model = (
          await persist(() =>
            new GLTFLoader()
              .setMeshoptDecoder(MeshoptDecoder)
              .setKTX2Loader(ktx)
              .loadAsync(MODEL.url, (e) => report('Loading GLB · ' + Math.round(e.loaded / 1024) + ' KB')),
          )
        ).scene;
      } finally {
        ktx.dispose();
      }
      model.scale.multiplyScalar(MODEL.scale);
      model.rotation.y += MODEL.yaw;
      const bounds = new T.Box3().setFromObject(model),
        center = bounds.getCenter(new T.Vector3());
      model.position.sub(center);
      model.position.y -= bounds.min.y - center.y;
      if (!Number.isFinite(center.x) || bounds.isEmpty() || bounds.max.y <= bounds.min.y)
        throw Error('Empty mesh');
      const next = [];
      MODEL.wheels.forEach((name, i) => {
        const wheel = model.getObjectByName(name);
        if (!wheel) return;
        const hub = new T.Group();
        hub.position.copy(wheel.position);
        wheel.parent.add(hub);
        hub.add(wheel);
        wheel.position.set(0, 0, 0);
        // The caliper follows the steering hub but stays off the spinning axle.
        const caliper = model.getObjectByName(name.replace(/^Wheel_/, 'Caliper_'));
        if (caliper && caliper !== wheel) hub.attach(caliper);
        next.push({ wheel, hub, front: i < 2, rest: wheel.rotation.x });
      });
      model.traverse((o) => {
        if (!o.isMesh) return;
        // Omit concealed details in the road's half-resolution reflection pass.
        if (/^(Cabin|Machined|Caliper|Detail|Badge)$/.test(o.material.name)) o.layers.set(1);
        o.castShadow = /paint|rubber|rim|carbon/i.test(o.material.name);
        function convert(m) {
          const name = m.name + ' ' + o.name;
          if (m.name === 'StopStrip') return stopStrip;
          if (m.name === 'Reverse') return reverse;
          if (m.name === 'Windows') {
            o.layers.set(1);
            return windowGlass();
          }
          if (m.name === 'Lenses') {
            m.depthWrite = false;
            return m;
          }
          if (/tail.?light|brake.?light/i.test(name)) return tail;
          if (/head.?light/i.test(name)) return head;
          if (!m.isMeshStandardMaterial || !/paint|body|glass|windshield/i.test(name)) return m;
          const copy = new T.MeshPhysicalMaterial();
          if (m.isMeshPhysicalMaterial) copy.copy(m);
          else {
            T.MeshStandardMaterial.prototype.copy.call(copy, m);
            copy.defines.PHYSICAL = '';
          }
          copy.clearcoat = 1;
          copy.clearcoatRoughness = 0.1;
          if (/glass|windshield/i.test(name))
            Object.assign(copy, {
              transmission: 0.6,
              thickness: 0.032,
              attenuationColor: new T.Color(0x53758e),
              attenuationDistance: 0.045,
            });
          return copy;
        }
        o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
        if (!Array.isArray(o.material)) vehicleFinish(o, o.material, maps);
      });
      if (model.userData.huracan) {
        exhaust.set(0.697, 0.356, 2.162);
        stop.position.set(0, 0.12, 2.11);

        hardware = rearHardware();
        model.add(hardware);
        plate = new T.Mesh(new T.BoxGeometry(0.464, 0.115, 0.018), plateMaterial());
        plate.rotation.x = 0.31;
        plate.position.set(0, 0.629, 2.181);
        model.add(plate);
        install = workshop(model, next, plate, hardware, head, tail, lamp);
        shellHome.copy(model.position);
        furnish('Lamborghini', model, new T.Group());
        install(builds.get('Lamborghini') ?? { ...factory });
      } else {
        paints = [];
        model.traverse((o) => {
          if (o.material?.name === 'Paint') paints.push(o.material);
        });
      }
      root.remove(body);
      disposeObject(body);
      body = model;
      root.add(model);
      wheels = next;
      if (install) shears = cutter('Lamborghini', catalog.Lamborghini, model, next, shellHome);
      if (!alternate) customize(state.build);
      model.visible = !alternate;
      if (!alternate) state.model = 'Lamborghini';
      report(MODEL.label + ' • ' + next.length + ' wheel nodes');
    } catch (e) {
      report('Procedural wedge • GLB unavailable · ' + e.message);
    }
  }
  // Laminated glass. High quality refracts the cabin through it; otherwise the
  // same thickness and Fresnel terms set its opacity.
  function windowGlass(tint = 0x839898, attenuation = 0x4b6664) {
    const glass = new T.MeshPhysicalMaterial({
      name: 'Windows',
      color: tint,
      roughness: 0.16,
      ior: 1.49,
      transmission: 0.83,
      thickness: 0.023,
      attenuationDistance: 0.044,
      attenuationColor: new T.Color(attenuation),
      clearcoat: 0.64,
      clearcoatRoughness: 0.09,
    });
    glass.transparent = true;
    glass.depthWrite = false;
    glass.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        #ifndef USE_TRANSMISSION
        float angle=clamp(abs(dot(normal,normalize(vViewPosition))),.05,1.);
        float fresnel=.04+.96*pow(1.-angle,5.);
        float transmit=exp(-.68/angle)*(1.-fresnel);
        diffuseColor.a=1.-transmit;
        // Clear glass has next to no body colour of its own.
        outgoingLight-=totalDiffuse*.93;
        outgoingLight*=vec3(.68,.85,.91)+fresnel*.37;
        #endif
        #include <opaque_fragment>`,
      );
    };

    windows.push(glass);
    return glass;
  }
  let alternate, cabinGlass;
  // Full interiors, built the first time their car is used.
  const cockpits = new Map();
  const furnish = (name, shell_, base) => {
    if (!cockpits.has(name)) cockpits.set(name, cockpit(name));
    cockpits.get(name).fit(shell_, base);
  };
  function inside() {
    const c = cockpits.get(state.model);
    return c?.root.parent ? c : null;
  }
  const rubber = tyreRubber(new T.MeshStandardMaterial({ name: 'Rubber', color: 0x1b1b1d }));
  function switchCar(name, color) {
    if (alternate) root.remove(alternate);
    const spec = catalog[name];
    Object.assign(dims, spec);
    state.model = name;
    state.engineHarmonic = spec.engineHarmonic;
    dims.eye = spec.eye;
    alternate = name === 'Lamborghini' ? null : streetCar(name, color ?? spec.color, { Head: head, Tail: tail, Glass: (cabinGlass ??= windowGlass(0x6f7c80, 0x33474a)), Rubber: rubber });
    body.visible = !alternate;
    tune = null;
    if (alternate) {
      // The tuner measures the car at the origin, so fit it before parenting.
      if (alternate.userData.detailed) {
        tune = tuner(alternate, { head, tail, lamp, hardware: rearHardware() });
        if (furnished.includes(name)) furnish(name, alternate.userData.body, alternate);
        if (deletable(name)) alternate.userData.cut = cutter(name, spec, alternate.userData.body, alternate.userData.wheels);
      }
      root.add(alternate);
    }
    shadow.scale.set((dims.w / 0.96) * 1, dims.l / 2.2, 1);
    lamp.position.z = -dims.l - 0.17;
    lamp.target.position.z = -dims.l - 10.8;
    if (alternate) exhaust.set(dims.w * 0.55, 0.3, dims.l + 0.02);
    else exhaust.set(0.697, 0.356, 2.162);
    stop.position.z = dims.l + 0.2;
    scene.userData.tune?.();
    customize(builds.get(name) ?? { ...factory, color: '#' + new T.Color(color ?? spec.color).getHexString() });
  }
  switchCar('Audi');
  reset();
  return {
    // Keep the interior live: wheel, dials and how much daylight gets in.
    furnish(camera, day) {
      const c = inside(), v = abs(state.speed), near = camera.position.distanceToSquared(pos) < 9;
      if (!c?.root.visible) return;
      const band = [0, 25, 50, 80, 115, 150, 185, 400], gear = band.findIndex((n) => v * 3.6 < n), low = band[gear - 1] || 0;
      c.update(root, { steer: state.steer, mph: v * 2.236936, heading: state.yaw, gear: track ? state.gear ?? 1 : state.speed < -0.2 ? 'R' : max(1, gear), rpm: track ? ((state.rpm ?? 900) - 800) / 7000 : 0.12 + 0.7 * ((v * 3.6 - low) / ((band[max(1, gear)] || 25) - low)) }, day, near);
    },
    get cockpit() {
      return inside();
    },
    breakWindow() {
      const glass = alternate?.getObjectByName('DriverGlass');
      if (glass) glass.visible = false;
    },
    switchCar,
    builds,
    dims,
    figures,
    get stage() {
      return stage();
    },
    // `tune({})` returns every car to stock; otherwise the patch fits this model.
    tune(patch) {
      if (!Object.keys(patch).length) stages.clear();
      else stages.set(state.model, { ...stage(), ...patch });
    },
    // Turn the wheels for a scripted move.
    roll(metres, steer = 0) {
      for (const { wheel, hub, front, radius = 0.35 } of alternate ? alternate.userData.wheels || [] : wheels) {
        wheel.rotation.x -= metres / radius;
        if (front) hub.rotation.y = steer;
      }
    },
    // Hub positions in the car's own space, for the garage's anchor points.
    hubs() {
      root.updateMatrixWorld(true);
      return (alternate ? alternate.userData.wheels || [] : wheels).map((w) => ({ front: w.front, at: root.worldToLocal(w.hub.getWorldPosition(new T.Vector3())) }));
    },
    // Hand the car to another road, or back to the streets with null.
    ride(next) {
      track = next;
      root.rotation.set(0, state.yaw, 0, 'YXZ');
      velocityYaw = state.yaw;
      orbit = wide = 0;
      Object.assign(lamp, next ? { distance: 95, angle: 0.42, intensity: 420 } : { distance: 38, angle: 0.5, intensity: 141 });
    },
    face(yaw) {
      state.yaw = velocityYaw = yaw;
      state.steer = 0;
    },
    // Each mode keeps its own performance parts.
    get stages() {
      return new Map(stages);
    },
    set stages(next) {
      stages.clear();
      for (const [k, n] of next) stages.set(k, n);
    },
    addObstacle(b) {
      solids.push(b);
    },
    displayModel() {
      return body.clone(true);
    },
    state,
    pos,
    root,
    exhaust,
    reset,
    update,
    pan(dx) {
      orbit -= dx * 0.006;
    },
    follow,
    load,
    customize,
    glassQuality(high) {
      for (const m of windows)
        if (m.transmission > 0 !== high) {
          m.transmission = high ? 0.83 : 0;
          m.needsUpdate = true;
        }
    },
    // Whether an option can be had on this body at all.
    offers: (k) => !['doors', 'roof', 'trunk'].includes(k) || deletable(state.model),
    get hasCustoms() {
      return alternate ? !!tune : !!install;
    },
  };
}
