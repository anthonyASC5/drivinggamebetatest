import * as T from 'three';
import { choices, factory, shell, tireLabels, wheelStyle } from './Customs.js';
import { catalog } from './systems/Fleet.js';

// The workshop parts were drawn around the Huracán. Fit the same catalogue to
// any car by mapping axle, bumper and sill positions, then seating hood and deck
// parts on the real bodywork with ray casts.
const ref = { front: -2.2, rear: 2.2, axleF: -1.16, axleR: 1.458, half: 0.96, wheel: 0.352 };
const slopes = [
  [-2.2, 0.5],
  [-1.82, 0.625],
  [-1.67, 0.67],
  [-1.42, 0.762],
  [-1.15, 0.85],
];
function sample(table, x) {
  for (let i = 1; i < table.length; i++)
    if (x <= table[i][0] || i === table.length - 1) {
      const [a, b] = [table[i - 1], table[i]];
      return b[1] + ((a[1] - b[1]) * (x - b[0])) / (a[0] - b[0]);
    }
}
const metal = (color, metalness, roughness) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide });

export function tuner(root, { head, tail, lamp, hardware }) {
  const spec = catalog[root.name],
    { paint, rim, wheels } = root.userData;
  const materials = {
    paint,
    carbon: metal(0x252b35, 0.39, 0.3),
    metal: metal(0xb2bac5, 0.67, 0.32),
    black: metal(0x12171d, 0.11, 0.67),
    rim: metal(0xd7d9e0, 0.63, 0.23),
    red: tail,
    ice: new T.MeshBasicMaterial({ color: new T.Color(1.2, 3.2, 5) }),
    amber: new T.MeshBasicMaterial({ color: new T.Color(4, 0.98, 0.045) }),
  };
  const caliper = metal(factory.caliper, 0.3, 0.35);
  // Hold every sprung part in one body group so rake and ride height work.
  const body = new T.Group(),
    fitted = new T.Group();
  root.updateMatrixWorld(true);
  for (const child of [...root.children]) if (!wheels.some((w) => w.hub === child)) body.add(child);
  root.add(body);
  fitted.name = 'Fitted';
  body.add(fitted);
  root.userData.body = body;
  const node = (name) => body.getObjectByName(name);
  const [hood, front, rear, mirrors, wing] = ['Hood', 'FrontBumper', 'RearBumper', 'Mirrors', 'Spoiler'].map(node);
  const hoodPaint = [];
  hood?.traverse((o) => o.material === paint && hoodPaint.push(o));

  const lamps = { Head: [], Tail: [] },
    painted = [],
    tailParts = [];
  const v = new T.Vector3();
  body.traverse((o) => {
    if (!o.isMesh) return;
    // Parts that come off with an option are not a mounting surface.
    let onWing = false;
    wing?.traverse((part) => (onWing ||= part === o));
    if (!onWing) tailParts.push(o);
    if (!onWing && /Paint|Module|Glass/.test(o.material.name)) painted.push(o);
    const kind = o.material === head ? 'Head' : o.material === tail ? 'Tail' : null;
    if (!kind) return;
    const { position } = o.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
      if (v.x > 0.2 && v.y > 0.35 && v.y < 1.5) lamps[kind].push(v.clone());
    }
  });
  const centre = (list, fallback) =>
    list.length ? list.reduce((a, b) => a.add(b), new T.Vector3()).divideScalar(list.length) : fallback;
  const headAt = centre(lamps.Head, new T.Vector3(spec.w * 0.7, 0.62, 0.3 - spec.l)),
    tailAt = centre(lamps.Tail, new T.Vector3(spec.w * 0.65, 0.85, spec.l - 0.06));
  const mirrorAt = new T.Vector3(spec.w * 0.9, spec.h * 0.64, -0.6);
  if (mirrors) {
    const b = new T.Box3().setFromObject(mirrors);
    mirrorAt.set(spec.w * 0.92, (b.min.y + b.max.y) / 2 - 0.05, (b.min.z + b.max.z) / 2);
  }
  const axle = (isFront) => {
    const all = wheels.filter((w) => w.front === isFront);
    return all.reduce((sum, w) => sum + w.hub.position.z, 0) / all.length;
  };
  const axleF = axle(true),
    axleR = axle(false);
  for (const item of wheels) {
    item.home = item.hub.position.clone();
    item.radius = item.home.y;
    item.outer = 0;
    item.rims = [];
    item.wheel.updateMatrixWorld(true);
    item.wheel.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material === rim) item.rims.push(o);
      if (o.material.name === 'Rubber') {
        const b = new T.Box3().setFromObject(o);
        item.outer = Math.max(Math.abs(b.min.x), Math.abs(b.max.x)) - Math.abs(item.home.x);
      }
    });
    item.kit = new T.Group();
    item.kit.scale.setScalar(item.radius / 0.35);
    item.kit.position.x = item.side * (item.outer - (0.112 * item.radius) / 0.35);
    item.wheel.add(item.kit);
    // Brake calipers stay on the steering hub behind the spinning spokes.
    const clamp = new T.Mesh(
      new T.TorusGeometry(item.radius * 0.5, item.radius * 0.1, 8, 10, 1.15).rotateY(Math.PI / 2).rotateX(-0.6),
      caliper,
    );
    clamp.position.x = item.side * (item.outer - 0.11);
    clamp.layers.set(1);
    item.hub.add(clamp);
  }
  const scale = wheels[0].radius / ref.wheel;
  const mapZ = (z) => {
    if (z < ref.front) return z - ref.front - spec.l;
    if (z < ref.axleF) return T.MathUtils.mapLinear(z, ref.front, ref.axleF, -spec.l, axleF);
    if (z < ref.axleR) return T.MathUtils.mapLinear(z, ref.axleF, ref.axleR, axleF, axleR);
    if (z < ref.rear) return T.MathUtils.mapLinear(z, ref.axleR, ref.rear, axleR, spec.l);
    return z - ref.rear + spec.l;
  };
  const caster = new T.Raycaster(),
    heights = new Map();
  caster.layers.enableAll();
  function surface(x, z) {
    const key = Math.round(x * 25) + ',' + Math.round(z * 25);
    if (!heights.has(key)) {
      // Cast in the resting pose, independent of the car's place in the world.
      const from = new T.Vector3(Math.round(x * 25) / 25, spec.h + 1, Math.round(z * 25) / 25);
      caster.set(body.localToWorld(from), new T.Vector3(0, -1, 0).transformDirection(body.matrixWorld));
      const hit = caster.intersectObjects(painted, false)[0];
      heights.set(key, hit ? body.worldToLocal(hit.point).y : null);
    }
    return heights.get(key);
  }
  // Rear lamps follow the curve of the tail in the same way.
  const tailLine = [
    [0.405, 2.115],
    [0.794, 1.96],
  ];
  function tailSurface(x, y) {
    const key = 't' + Math.round(x * 25) + ',' + Math.round(y * 25);
    if (!heights.has(key)) {
      const from = new T.Vector3(Math.round(x * 25) / 25, Math.round(y * 25) / 25, spec.l + 1);
      caster.set(body.localToWorld(from), new T.Vector3(0, 0, -1).transformDirection(body.matrixWorld));
      const hit = caster.intersectObjects(tailParts, false)[0];
      const z = hit && body.worldToLocal(hit.point).z;
      heights.set(key, z > spec.l - 0.6 ? z : null);
    }
    return heights.get(key);
  }
  const deck = () => surface(0.3, spec.l - 0.16) ?? surface(0.3, spec.l - 0.4) ?? spec.h * 0.75;
  const place = {
    hood(p) {
      const y = p.y - sample(slopes, p.z);
      p.x *= spec.w / ref.half;
      p.z = mapZ(p.z);
      p.y = (surface(p.x, p.z) ?? headAt.y + 0.12) + y;
    },
    fenders(p) {
      const isFront = p.z < 0.2;
      p.x *= spec.w / ref.half;
      p.z = (p.z - (isFront ? ref.axleF : ref.axleR)) * scale + (isFront ? axleF : axleR);
      p.y *= scale;
    },
    spoiler(p, at) {
      p.x *= (spec.w * 0.96) / ref.half;
      p.y += at - 0.89;
      p.z = p.z - ref.rear + spec.l - 0.03;
    },
    headlights(p) {
      p.x += Math.sign(p.x) * (headAt.x - 0.66);
      p.y += headAt.y - 0.6;
      p.z += headAt.z + 1.85;
    },
    taillights(p) {
      if (Math.abs(p.x) > 0.41) p.x += Math.sign(p.x) * Math.min(tailAt.x - 0.6, spec.w - 0.86);
      p.y += tailAt.y - 0.79;
      p.z += (tailSurface(p.x, p.y) ?? tailAt.z) + 0.012 - sample(tailLine, Math.abs(p.x) - Math.max(0, tailAt.x - 0.6));
    },
    mirrors(p) {
      p.x += Math.sign(p.x) * (mirrorAt.x - 0.856);
      p.y += mirrorAt.y - 0.717;
      p.z += mirrorAt.z + 0.569;
    },
    default(p) {
      p.x *= spec.w / ref.half;
      p.y *= scale;
      p.z = mapZ(p.z);
    },
  };
  // Rebuild the workshop parts one option at a time, so each gets its own fit.
  function fit(build) {
    for (const mesh of [...fitted.children]) {
      mesh.geometry.dispose();
      mesh.removeFromParent();
    }
    body.rotation.x = body.position.y = 0;
    root.updateMatrixWorld(true);
    const plain = Object.fromEntries(Object.keys(choices).map((k) => [k, 0]));
    for (const key of ['hood', 'front', 'rear', 'fenders', 'skirts', 'diffuser', 'splitter', 'mirrors', 'headlights', 'taillights', 'spoiler']) {
      if (!build[key] || (key === 'splitter' && build.front === 3)) continue;
      const scratch = new T.Group(),
        door = new T.Group(),
        parts = [];
      door.name = 'DriverDoor';
      scratch.add(door);
      shell(scratch, { ...plain, [key]: build[key] }, materials, parts);
      const base = key === 'spoiler' ? deck() : 0,
        warp = place[key] ?? place.default;
      for (const mesh of parts) {
        const { position } = mesh.geometry.attributes;
        for (let i = 0; i < position.count; i++) {
          warp(v.fromBufferAttribute(position, i), base);
          position.setXYZ(i, v.x, v.y, v.z);
        }
        mesh.geometry.computeVertexNormals();
        mesh.geometry.computeBoundingSphere();
        mesh.layers.set(1);
        fitted.add(mesh);
      }
    }
  }
  if (hardware) {
    hardware.scale.set(spec.w / ref.half, scale, 1);
    hardware.position.z = spec.l - 2.32;
    body.add(hardware);
  }
  const wheelbase = axleR - axleF;
  let last = '';
  return (build) => {
    paint.color.set(build.color);
    caliper.color.set(build.caliper);
    materials.rim.color.set(build.rimColor);
    rim?.color.set(build.rimColor);
    for (const o of hoodPaint) o.material = build.hood === 1 ? materials.carbon : paint;
    if (hood) hood.visible = build.hood !== 3;
    if (front) front.visible = build.front !== 3;
    if (rear) rear.visible = build.rear !== 3;
    if (mirrors) mirrors.visible = !build.mirrors;
    if (wing) wing.visible = !build.spoiler;
    if (hardware) hardware.visible = build.rear === 3;
    lamp.color.set([0xfff3da, 0xffbc67, 0xbde8ff][build.headlights]);
    const style = Object.keys(choices)
      .map((k) => build[k])
      .join(',');
    const rebuild = style !== last;
    last = style;
    if (rebuild) fit(build);
    body.rotation.x = -Math.atan(build.rake / 1000 / wheelbase);
    body.position.y = build.height * 0.001;
    for (const item of wheels) {
      const { front: steers, hub, home, side, kit } = item;
      const design = steers ? build.frontRim : build.rearRim;
      for (const mesh of item.rims) mesh.visible = !design;
      if (rebuild) {
        for (const mesh of [...kit.children]) {
          mesh.geometry.dispose();
          mesh.removeFromParent();
        }
        wheelStyle({ wheel: kit, side }, design, tireLabels()[build.tires - 1], materials, []);
        kit.traverse((o) => o.layers.set(1));
      }
      const camber = T.MathUtils.degToRad(steers ? build.frontCamber : build.rearCamber);
      hub.position.copy(home);
      hub.position.x += side * (steers ? build.frontTrack : build.rearTrack) * 0.0005;
      hub.position.y += 0.084 * Math.abs(Math.sin(camber));
      hub.rotation.order = 'ZYX';
      hub.rotation.z = -side * camber;
    }
  };
}
