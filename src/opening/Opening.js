import { lightingFixtures } from '../graphics.js';
import * as T from 'three';
import { loadModel } from '../systems/Models.js';
import { worldGun, hasGun } from '../weapons/Arsenal.js';
import { desertEagle } from '../weapons/DesertEagle.js';
import { cabin, glassX } from './Cabin.js';
import { dress, infected, orient } from './Infected.js';

const { clamp, lerp, smoothstep } = T.MathUtils;
const ease = (t) => smoothstep(t, 0, 1);
const V = (x, y, z) => new T.Vector3(x, y, z);
// Seconds since the lights went out. Everything before IMPACT can be skipped.
const IMPACT = 11.2,
  RETRY = 9.9,
  // Hesitate past DOOM and the window gives way first.
  DOOM = IMPACT + 11;

// Head track: time, yaw (left is positive), pitch, roll, then the eye point.
const track = [
  [0, 0.1, -1.0, 0.36, -0.405, 1.0, 0.03],
  [2.7, 0.14, -0.98, 0.38, -0.402, 1.0, 0.03],
  [3.9, 0.02, -0.8, 0.24, -0.385, 1.03, 0.08],
  [5.0, -0.1, -0.42, 0.1, -0.372, 1.09, 0.15],
  [5.9, 0.03, -0.05, -0.03, -0.37, 1.13, 0.2],
  [7.0, -0.1, -0.04, 0, -0.37, 1.13, 0.19],
  [8.4, 0.12, -0.03, 0.01, -0.37, 1.13, 0.17],
  [9.5, 0.5, -0.03, 0, -0.365, 1.13, 0.17],
  [10.2, 0.5, -0.06, 0, -0.365, 1.13, 0.18],
  [11.0, 0.04, -0.3, 0, -0.37, 1.125, 0.19],
  [11.2, 0.04, -0.3, 0, -0.37, 1.125, 0.19],
  [11.48, 1.5, 0.03, -0.16, -0.3, 1.14, 0.17],
  [13.0, 1.46, 0.0, -0.07, -0.27, 1.135, 0.17],
  [13.7, -0.86, -0.62, 0.05, -0.27, 1.12, 0.2],
  [15.2, -0.86, -0.64, 0.03, -0.27, 1.12, 0.2],
];
function sample(t, out) {
  let i = 1;
  while (i < track.length - 1 && track[i][0] < t) i++;
  const a = track[i - 1],
    b = track[i],
    k = ease(clamp((t - a[0]) / (b[0] - a[0]), 0, 1));
  for (let j = 0; j < 6; j++) out[j] = lerp(a[j + 1], b[j + 1], k);
  return out;
}
// How far the eyelids are parted.
const lids = [[0, 0], [1.3, 0], [1.75, 0.2], [2.2, 0.02], [2.7, 0.02], [3.3, 0.5], [3.62, 0.04], [3.8, 0.06], [4.5, 0.85], [4.72, 0.18], [5.05, 1]];
function parted(t) {
  for (let i = 1; i < lids.length; i++)
    if (t < lids[i][0]) return lerp(lids[i - 1][1], lids[i][1], ease((t - lids[i - 1][0]) / (lids[i][0] - lids[i - 1][0])));
  return 1;
}

export async function openingScene(scene, camera, car, world, fx, sound, g, canvas) {
  const [monster, handModel, lapModel] = await Promise.all([
    infected(),
    loadModel('assets/opening/player-hands.glb'),
    loadModel('assets/opening/player-lap.glb'),
  ]);
  const stage = new T.Group(),
    room = cabin();
  car.root.add(stage);
  stage.add(room.root);
  if (monster) stage.add(monster.root);
  const lap = lapModel && dress(lapModel);
  if (lap) {
    lap.position.set(-0.37, 0, 0);
    stage.add(lap);
  }
  if (handModel) dress(handModel);
  const hand = (name) => {
    const o = handModel?.getObjectByName(name);
    const group = new T.Group();
    if (o) {
      o.position.set(0, 0, 0);
      group.add(o);
    }
    stage.add(group);
    return group;
  };
  const reach = hand('Reach'),
    grip = hand('Grip'),
    steer = hand('Wheel');
  // The modelled hand is a right hand. Mirror it for the wheel.
  steer.scale.x = -1;
  const makeGun = () => (hasGun('Desert Eagle') ? worldGun('Desert Eagle') : desertEagle(stage));
  const gun = makeGun(),
    held = makeGun();
  for (const o of [gun, held]) o.traverse((m) => m.layers.set(1));
  stage.add(gun);
  grip.add(held);
  gun.visible = held.visible = true;
  const seat = V(0.36, 0.516, 0.05);
  gun.position.copy(seat);
  gun.rotation.set(0, 0.5, -Math.PI / 2);

  // Cool sky light and warm instrument spill share the street-lamp pool.
  const fixtures = [
    [V(-0.12, 1.27, -0.02), 0x9fbcf0, 1.05, 3.4],
    [V(-0.36, 0.99, -0.42), 0xff9a55, 0.05, 1.2],
  ].map(([at, color, power, range]) => {
    const light = lightingFixtures.fixture(color, power, range);
    light.userData = { at, power };
    light.position.set(0, -900, 0);
    world.lights.fixture(light);
    return light;
  });

  // Tempered glass breaks into hundreds of small blunt cubes.
  const COUNT = 760,
    bit = new T.IcosahedronGeometry(0.0058, 0).scale(1, 0.62, 1),
    shards = new T.InstancedMesh(
      bit,
      new T.MeshStandardMaterial({ color: 0xbfd9d6, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.5 }),
      COUNT,
    );
  shards.layers.set(1);
  shards.frustumCulled = false;
  shards.visible = false;
  stage.add(shards);
  const bits = Array.from({ length: COUNT }, () => ({ p: V(0, 0, 0), v: V(0, 0, 0), r: new T.Euler(), w: V(0, 0, 0), s: 1 }));
  const dummy = new T.Object3D();
  function shatter() {
    shards.visible = true;
    for (const b of bits) {
      const y = 0.95 + Math.random() * 0.37,
        z = lerp(0.36, -0.68 + Math.max(0, y - 1) * 2.2, Math.random());
      b.p.set(glassX(y), y, z);
      const near = Math.exp(-((y - 1.14) ** 2 + (z + 0.05) ** 2) * 26),
        out = Math.random() < 0.78 ? -1 : 0.3;
      b.v.set(out * (0.5 + Math.random() * 1.6 + near * 3.2), (y - 1.12) * 4 * near + Math.random() * 0.9, (z + 0.05) * 5 * near + (Math.random() - 0.5) * 0.9);
      b.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(26);
      b.s = 0.5 + Math.random() * 1.15;
    }
  }
  // Fine droplets, stretched along their path, thrown out behind the target.
  const DROPS = 420,
    drops = new T.InstancedMesh(
      new T.SphereGeometry(1, 10, 8),
      new T.MeshStandardMaterial({ color: 0x3d0302, roughness: 0.14 }),
      DROPS,
    ),
    drip = Array.from({ length: DROPS }, () => ({ p: V(0, 0, 0), v: V(0, 0, 0), r: 0 }));
  drops.layers.set(1);
  drops.frustumCulled = false;
  drops.visible = false;
  stage.add(drops);
  function spray(from) {
    drops.visible = true;
    drip.forEach((d, i) => {
      const cone = Math.random() * Math.PI * 2,
        wide = Math.random() ** 1.6 * 1.5,
        fast = 0.8 + Math.random() * 3.6;
      d.p.copy(from);
      d.p.x -= Math.random() * 0.08;
      d.v.set(-fast, Math.sin(cone) * wide + 0.7, Math.cos(cone) * wide);
      // A little comes back over the sill.
      if (i % 9 === 0) d.v.set(0.5 + Math.random() * 0.7, Math.random() * 0.8, (Math.random() - 0.5) * 1.1);
      d.r = 0.0012 + Math.random() ** 3 * 0.0062;
    });
  }
  function bleed(dt) {
    drip.forEach((d, i) => {
      const floor = d.p.x > -0.86 && d.p.x < -0.69 ? 0.964 : 0.03 - car.pos.y;
      if (d.p.y > floor) {
        d.v.y -= 9.8 * dt;
        d.p.addScaledVector(d.v, dt);
        dummy.position.copy(d.p);
        dummy.quaternion.setFromUnitVectors(a.set(0, 0, 1), b.copy(d.v).normalize());
        dummy.scale.set(d.r, d.r, d.r * (1 + d.v.length() * 1.1));
      } else {
        dummy.position.copy(d.p).setY(floor);
        dummy.quaternion.identity();
        dummy.scale.set(d.r * 2, 0.0004, d.r * 2);
      }
      dummy.updateMatrix();
      drops.setMatrixAt(i, dummy.matrix);
    });
    drops.instanceMatrix.needsUpdate = true;
  }
  function simulate(dt) {
    bits.forEach((b, i) => {
      b.v.y -= 9.8 * dt;
      b.p.addScaledVector(b.v, dt);
      const floor = b.p.x < -0.86 ? -car.pos.y + 0.012 : b.p.x < -0.69 ? 0.965 : b.p.x < -0.08 ? 0.655 : 0.565;
      if (b.p.y < floor) {
        b.p.y = floor;
        b.v.multiplyScalar(0.3);
        b.v.y = Math.abs(b.v.y) * 0.5;
        b.w.multiplyScalar(0.4);
      }
      b.r.x += b.w.x * dt;
      b.r.y += b.w.y * dt;
      b.r.z += b.w.z * dt;
      dummy.position.copy(b.p);
      dummy.rotation.copy(b.r);
      dummy.scale.setScalar(b.s);
      dummy.updateMatrix();
      shards.setMatrixAt(i, dummy.matrix);
    });
    shards.instanceMatrix.needsUpdate = true;
  }

  document.body.insertAdjacentHTML('beforeend', '<div id="wake" hidden><i></i><i></i><b></b><span>Enter · Skip</span></div>');
  const wake = document.getElementById('wake'),
    [upperLid, lowerLid] = wake.querySelectorAll('i'),
    haze = wake.querySelector('b'),
    skipHint = wake.querySelector('span');

  let t = 0,
    clock = 0,
    grabbed = -1,
    fired = -1,
    pounds = 0,
    nextPound = 0,
    striking = 0,
    cracks = 0,
    kick = 0,
    skip = false,
    taken = -1,
    fresh = true,
    lookX = 0,
    lookY = 0,
    freeLook = false,
    lastYaw = 0,
    lastPitch = 0,
    cues = 0;
  const pose = [0, 0, 0, 0, 0, 0],
    eye = V(0, 0, 0),
    aim = new T.Quaternion(),
    turn = new T.Euler(0, 0, 0, 'YXZ'),
    q = new T.Quaternion(),
    a = V(0, 0, 0),
    b = V(0, 0, 0),
    world_ = V(0, 0, 0);
  const local = (v) => car.root.localToWorld(world_.copy(v));
  const cue = (name) => sound.cue?.(name);

  function start(fast) {
    t = fast ? RETRY : 0;
    room.loose.visible = true;
    clock = 0;
    grabbed = fired = taken = -1;
    pounds = striking = cracks = kick = lookX = lookY = cues = 0;
    nextPound = IMPACT;
    skip = false;
    freeLook = false;
    fresh = true;
    room.reset();
    stage.visible = true;
    shards.visible = drops.visible = false;
    gun.visible = true;
    grip.visible = reach.visible = steer.visible = false;
    if (lap) lap.visible = true;
    if (monster) monster.root.visible = true;
    for (const light of fixtures) light.intensity = light.userData.power;
  }
  // Return the car to its driving state and park the lights out of range.
  function finish() {
    stage.visible = false;
    room.show(false);
    wake.hidden = true;
    delete document.body.dataset.opening;
    canvas.style.filter = '';
    for (const light of fixtures) light.position.set(0, -900, 0);
    if (camera.userData.fov) {
      camera.fov = camera.userData.fov;
      camera.updateProjectionMatrix();
      camera.userData.fov = 0;
    }
  }

  function stalk(dt) {
    const { state, arms, root } = monster;
    root.visible = fired < 0 || t - fired < 1.5;
    const walk = clamp((t - 6.1) / 3.6, 0, 1);
    if (t < IMPACT) {
      // A figure drags itself through the headlights and slips behind the pillar.
      root.visible = t > 5.4 && t < 9.95;
      const x = lerp(2.0, -1.72, Math.pow(walk, 1.15)),
        z = lerp(-8.2, -2.5, walk),
        gait = Math.sin(t * 4.4);
      state.pelvis.set(x, 0.88 + 0.035 * Math.abs(gait), z);
      state.lean = 0.3 + 0.07 * gait;
      state.roll = 0.13 * gait;
      state.heading = lerp(-0.62, -0.35, walk);
      state.offset.set(0, -0.012, 0);
      // It notices you half way across.
      a.set(x - 1.5, 0.9, z + 3);
      b.set(-0.37, 1.2, 0.2);
      state.gaze.copy(a).lerp(b, ease(clamp((t - 7.6) / 0.5, 0, 1)));
      state.tilt = 0.35 * ease(clamp((t - 7.6) / 0.5, 0, 1)) + 0.05 * gait;
      state.jaw = 0.2;
      for (const arm of arms) {
        arm.reach.set(x + arm.side * 0.24 - 0.12, 0.86 + arm.side * 0.12 + 0.03 * gait, z + 0.34 + arm.side * gait * 0.09);
        arm.palm.set(0, -0.3, 1);
        arm.up.set(-0.2, -0.7, 0.8);
      }
      monster.solve();
      return;
    }
    const since = t - IMPACT,
      arrive = 1 - Math.pow(1 - clamp(since / 0.16, 0, 1), 3),
      breathe = Math.sin(t * 5.3) * 0.5 + Math.sin(t * 8.9) * 0.5;
    striking = Math.max(0, striking - dt * 4.6);
    const lunge = Math.sin(striking * Math.PI),
      inside = taken < 0 ? 0 : ease(clamp((t - taken) / 0.42, 0, 1));
    state.heading = Math.PI / 2 + 0.05 * Math.sin(t * 1.9);
    state.lean = 1.06 + 0.035 * breathe;
    state.roll = 0.05 * Math.sin(t * 2.3);
    state.pelvis.set(lerp(-1.7, -1.43, arrive) - lunge * 0.05, lerp(0.45, 0.75, arrive), 0.0 + 0.02 * Math.sin(t * 1.3));
    state.offset.set(-0.012 - lunge * 0.035 + 0.006 * breathe, -0.012 + 0.012 * Math.sin(t * 3.1), 0.025 * Math.sin(t * 1.7));
    b.copy(eye);
    state.gaze.copy(b).add(a.set(0, 0.04 * Math.sin(t * 7), 0.05 * Math.sin(t * 5.1)));
    state.tilt = 0.22 * Math.sin(t * 1.45) + 0.05 * Math.sin(t * 23) * striking;
    state.jaw = 0.45 + 0.4 * Math.sin(t * 4.1) + 0.35 * striking;
    if (inside) {
      // Through the frame, head first, until its teeth fill the view.
      state.pelvis.x += 0.52 * inside;
      state.pelvis.y += 0.1 * inside;
      state.lean += 0.2 * inside;
      state.offset.x += 0.07 * inside;
      state.jaw = 1.15 + 0.2 * Math.sin(t * 31);
      state.tilt = 0.4 * Math.sin(t * 17) * inside;
    }
    if (fired >= 0) {
      // The round snaps the head back before the body slides out of view.
      const f = t - fired,
        snap = 1 - Math.pow(1 - clamp(f / 0.11, 0, 1), 3),
        drop = clamp((f - 0.12) / 0.8, 0, 1);
      state.pelvis.x -= 0.16 * snap + 0.55 * drop;
      state.pelvis.y -= 1.15 * drop * drop;
      state.lean -= 0.62 * snap;
      state.gaze.copy(state.neck).add(a.set(0.6, 0.15 + 0.62 * snap, 0.12 * snap));
      state.tilt = 0.7 * snap;
      state.jaw = 1;
    }
    for (const arm of arms) {
      const active = pounds % 2 === (arm.side > 0 ? 0 : 1),
        y = 1.105 + (arm.side > 0 ? 0.03 : -0.015),
        z = arm.side > 0 ? -0.295 : 0.205;
      // The wrist sits a flattened palm's depth behind the pane.
      const pull = active ? lunge : 0;
      const nx = 0.235 + 0.9 * (y - 0.95);
      arm.palm.set(1, -nx, 0).normalize();
      arm.up.set(nx, 1, arm.side * -0.1).normalize();
      arm.reach.set(glassX(y) - 0.0125 - pull * 0.17 - (1 - arrive) * 0.4, y - 0.075 + pull * 0.05 - (1 - arrive) * 0.35, z);
      if (inside) {
        arm.reach.x += 0.42 * inside;
        arm.reach.y += 0.05 * Math.sin(t * 19 + arm.side);
        arm.reach.z *= 1 - 0.55 * inside;
      }
      if (fired >= 0) {
        const f = clamp((t - fired - 0.04) / 0.55, 0, 1);
        arm.reach.x -= 0.5 * f;
        arm.reach.y += 0.14 * Math.sin(f * Math.PI) - 1.1 * f * f;
      }
    }
    monster.solve();
  }
  function assault() {
    if (t < nextPound || fired >= 0 || taken >= 0) return;
    const first = nextPound === IMPACT;
    nextPound = t + (first ? 0.95 : (0.42 + Math.random() * 0.75) * (t > DOOM - 4 ? 0.45 : 1));
    pounds++;
    striking = first ? 0 : 1;
    const side = pounds % 2 ? -1 : 1,
      y = 1.1 + Math.random() * 0.05,
      z = (side > 0 ? -0.295 : 0.205) + (Math.random() - 0.5) * 0.05;
    room.pane.palm(y - 0.075, z, side);
    room.pane.fog(1.09, 0.02);
    room.knock((first ? 5 : 1.8) * side);
    if (first) {
      room.pane.palm(1.05, -0.295, 1);
      cue('slam');
      sound('scream', local(V(-0.95, 1.1, 0)));
    } else {
      cue('thud');
      if (pounds % 3 === 0) sound(Math.random() < 0.4 ? 'scream' : 'growl', local(V(-0.95, 1.1, 0)));
    }
    kick = first ? 1 : 0.42;
    // The pane weakens but never fails before you fire.
    if (pounds % 2 === 0 && cracks < 4) {
      room.pane.crack(1.06 + Math.random() * 0.15, side * -0.2 + (Math.random() - 0.5) * 0.16, cracks++);
      cue('crack');
    }
  }
  const schedule = [
    [0.1, () => cue('ring')],
    ...[0.7, 1.8, 2.9, 4.0, 5.1].map((at) => [at, () => cue('heart')]),
    [1.5, () => cue('breath')],
    [4.4, () => cue('breath')],
    [5.6, () => cue('radio')],
    [7.3, () => sound('growl', local(V(0, 1.2, -5)))],
    [8.9, () => cue('heart')],
    [9.8, () => cue('heart')],
    [10.6, () => cue('breath')],
  ];

  // `phase` drives the prompt and which inputs the caller accepts.
  // The same cabin, borrowed by the scene with the passenger.
  let riding = 0;
  const api = {
    start,
    finish,
    stage,
    board() {
      start(false);
      room.loose.visible = false;
      riding = 0;
      room.attach(car);
      room.show(true);
      if (monster) monster.root.visible = false;
      gun.visible = true;
      gun.position.set(0.02, 0.62, -0.02);
    },
    // Hands for one frame: a wheel, or a revolver swung across to the other seat.
    ride(dt, { eye: at, aim: facing, grabbed: f, dead }) {
      riding += dt;
      const blink = room.update(dt, riding, 0.9), armed = f >= 0.3;
      steer.visible = !armed || dead > 1.1;
      orient(steer, a.set(0.12, 0.3, -0.95), b.set(1, 0, 0.12));
      a.set(0, 1, 0).applyQuaternion(steer.quaternion);
      b.set(0, 0, 1).applyQuaternion(steer.quaternion);
      steer.position.set(-0.534, 0.907, -0.379).addScaledVector(a, -0.092).addScaledVector(b, -0.025);
      gun.visible = f < 0.3;
      grip.visible = armed && dead < 1.3;
      if (grip.visible) {
        const k = ease(clamp((f - 0.3) / 0.55, 0, 1)), recoil = dead >= 0 ? Math.exp(-dead * 7) * Math.min(1, dead * 40) : 0, lower = ease(clamp((dead - 0.8) / 0.5, 0, 1));
        b.set(0.07, -0.1 - 0.34 * lower + 0.05 * recoil, -0.27 + 0.07 * recoil).applyQuaternion(facing).add(at);
        q.copy(facing).multiply(new T.Quaternion().setFromEuler(turn.set(0.5 * recoil - 0.5 * lower, 0.04, 0)));
        grip.position.copy(gun.position).lerp(b, k);
        grip.quaternion.copy(gun.quaternion).slerp(q, k);
      }
      if (drops.visible) bleed(dt);
      room.wheel.rotation.z = 0.03 * Math.sin(riding * 0.9);
      for (const light of fixtures) light.position.copy(local(light.userData.at));
      fixtures[1].intensity = 0.03 + 0.03 * blink;
    },
    blast(where) {
      fx.fire(grip, true);
      spray(a.copy(where));
      for (const d of drip) d.v.x *= -1;
      sound('eagle', local(where));
      cue('ring');
      room.knock(5);
    },
    alight: finish,
    get phase() {
      if (taken >= 0) return 'taken';
      if (fired >= 0) return 'shot';
      if (grabbed >= 0) return t - grabbed > 1.05 ? 'aim' : 'grab';
      return t > IMPACT + 1.6 ? 'gun' : t < IMPACT - 0.4 ? 'wake' : 'attack';
    },
    look(dx, dy) {
      if (!dx && !dy) return;
      if (!freeLook) { lookX = lastYaw; lookY = lastPitch; freeLook = true; }
      lookX -= dx * 0.0022;
      lookY = clamp(lookY - dy * 0.0022, -Math.PI / 2, Math.PI / 2);
    },
    skip() {
      if (t < RETRY) skip = true;
    },
    grab() {
      if (api.phase !== 'gun') return false;
      grabbed = t;
      return true;
    },
    shoot() {
      if (api.phase !== 'aim') return false;
      fired = t;
      kick = 1.5;
      room.pane.mesh.visible = false;
      shatter();
      fx.fire(grip, true);
      a.copy(monster ? monster.head.position : V(-0.87, 1.13, 0)).setX(-0.86);
      spray(a);
      sound('eagle', local(a));
      cue('glass');
      cue('ring');
      room.knock(6);
      return true;
    },
    // Returns true once the camera is free to leave the car.
    update(dt, fov) {
      if (fresh) {
        // Saved ride height is applied after loading, so fit the cabin late.
        fresh = false;
        room.attach(car);
        room.show(true);
      }
      if (skip) {
        skip = false;
        t = RETRY;
      }
      t += dt;
      clock += dt;
      if (t > DOOM && fired < 0 && taken < 0) {
        taken = t;
        room.pane.mesh.visible = false;
        shatter();
        kick = 1.6;
        cue('glass');
        cue('slam');
        sound('scream', local(V(-0.7, 1.1, 0)));
      }
      document.body.dataset.opening = api.phase;
      wake.hidden = false;
      while (cues < schedule.length && schedule[cues][0] <= t) {
        if (t - schedule[cues][0] < 0.3) schedule[cues][1]();
        cues++;
      }
      assault();
      kick = Math.max(0, kick - dt * 2.4);
      const reload = fired >= 0 ? t - fired : -1,
        engine = reload > 1.75;
      const blink = room.update(dt, clock, t < 4 ? 0.35 : engine ? 1 : 0.62);

      // Blend the scripted gaze, your own glances and the weapon view.
      sample(Math.min(t, 15.2), pose);
      let [yaw, pitch, roll] = pose;
      eye.set(pose[3], pose[4], pose[5]);
      if (t > 15.2) {
        // Left alone, you keep checking between the gun and the window.
        const cycle = (t - 15.2) % 5.2,
          back = ease(clamp(cycle / 0.6, 0, 1)) * (1 - ease(clamp((cycle - 2.4) / 0.6, 0, 1)));
        yaw = lerp(-0.86, 1.4, back);
        pitch = lerp(-0.64, 0.02, back);
      }
      if (grabbed >= 0) {
        const f = t - grabbed,
          down = ease(clamp(f / 0.3, 0, 1)),
          up = ease(clamp((f - 0.5) / 0.55, 0, 1));
        yaw = lerp(lerp(yaw, -0.86, down), 1.42, up);
        pitch = lerp(lerp(pitch, -0.64, down), 0.0, up);
        roll = lerp(roll, -0.05, up);
        eye.lerp(a.set(-0.24, 1.115, 0.17), down * (1 - up)).lerp(b.set(-0.1, 1.135, 0.19), up);
      }
      if (reload > 0.95) {
        // Watch it fall, breathe, then find the wheel.
        const f = ease(clamp((reload - 0.95) / 0.75, 0, 1));
        yaw = lerp(yaw, 0.02, f);
        pitch = lerp(pitch, -0.2, f);
        eye.lerp(a.set(-0.37, 1.13, 0.2), f);
      } else if (reload > 0.25) pitch -= 0.16 * Math.sin(((reload - 0.25) / 0.7) * Math.PI);
      if (taken >= 0) {
        const f = ease(clamp((t - taken) / 0.2, 0, 1));
        yaw = lerp(yaw, 1.5, f);
        pitch = lerp(pitch, 0.06, f);
        roll += 0.5 * f * clamp((t - taken) / 1.3, 0, 1);
        eye.lerp(a.set(-0.12, 1.08, 0.12), f);
        kick = Math.max(kick, 0.8);
      }
      const fear = t > IMPACT && fired < 0 ? 1 : 0.35;
      lastYaw = yaw; lastPitch = pitch;
      yaw = (freeLook && taken < 0 ? lookX : yaw) + Math.sin(clock * 1.7) * 0.007 * fear + Math.sin(clock * 37) * 0.018 * kick;
      pitch = (freeLook && taken < 0 ? lookY : pitch) + Math.sin(clock * 2.6) * 0.006 * fear + Math.sin(clock * 43) * 0.024 * kick;
      roll += Math.sin(clock * 29) * 0.022 * kick;
      eye.y += Math.sin(clock * (t > IMPACT ? 5.2 : 2)) * 0.003;
      eye.x += Math.sin(clock * 51) * 0.006 * kick;
      camera.position.copy(local(eye));
      aim.setFromEuler(turn.set(clamp(pitch, -Math.PI / 2, Math.PI / 2), yaw, roll));
      camera.quaternion.copy(car.root.quaternion).multiply(aim);
      const zoom = fov + (t < 5 ? 0 : 3) - (api.phase === 'aim' ? 5 : 0);
      if (!camera.userData.fov) camera.userData.fov = camera.fov;
      camera.fov += (zoom - camera.fov) * (1 - Math.exp(-dt * 7));
      camera.updateProjectionMatrix();

      if (monster) stalk(dt);

      // Reach across, close on the grip and bring the revolver up.
      const f = grabbed >= 0 ? t - grabbed : -1;
      reach.visible = f >= 0 && f < 0.46;
      grip.visible = f >= 0.46 && reload < 1.5;
      gun.visible = f < 0.46;
      if (reach.visible) {
        const k = ease(clamp(f / 0.44, 0, 1));
        reach.position.set(0.02, 0.62, 0.34).lerp(a.set(0.315, 0.615, 0.115), k);
        reach.quaternion.setFromEuler(turn.set(-1.5 - 0.2 * k, -0.45, 0.1));
        // Palm down: turn the open hand over the weapon.
        reach.rotateY(Math.PI);
      }
      if (grip.visible) {
        const k = ease(clamp((f - 0.46) / 0.6, 0, 1)),
          recoil = reload >= 0 ? Math.exp(-reload * 7) * Math.min(1, reload * 40) : 0,
          lower = ease(clamp((reload - 0.95) / 0.5, 0, 1));
        b.set(0.085, -0.098 - 0.34 * lower + 0.055 * recoil, -0.3 + 0.075 * recoil)
          .applyQuaternion(aim)
          .add(eye);
        q.copy(aim).multiply(new T.Quaternion().setFromEuler(turn.set(0.55 * recoil - 0.5 * lower + 0.012 * Math.sin(clock * 9), 0.06, 0)));
        grip.position.copy(seat).lerp(b, k);
        grip.quaternion.copy(gun.quaternion).slerp(q, k);
      }
      steer.visible = reload > 1.0;
      if (steer.visible) {
        const k = ease(clamp((reload - 1.0) / 0.45, 0, 1));
        // Fingers close around the rim at nine o'clock with the forearm low.
        orient(steer, a.set(0.12, 0.3, -0.95), b.set(1, 0, 0.12));
        a.set(0, 1, 0).applyQuaternion(steer.quaternion);
        b.set(0, 0, 1).applyQuaternion(steer.quaternion);
        steer.position.set(-0.534, 0.907, -0.379).addScaledVector(a, -0.092).addScaledVector(b, -0.025);
        a.set(-0.47, 0.62, 0.05);
        steer.position.lerp(a, 1 - k);
      }
      if (lap) lap.visible = true;
      if (shards.visible) simulate(dt);
      if (drops.visible) bleed(dt);
      if (reload > 1.55 && reload - dt <= 1.55) cue('crank');
      room.wheel.rotation.z = 0.02 * Math.sin(clock * 0.8) + 0.12 * kick;

      // The fill leans towards whatever you are looking at.
      for (const light of fixtures) light.position.copy(local(light.userData.at));
      a.copy(fixtures[0].userData.at);
      a.x += 0.32 * clamp(-yaw, 0, 1);
      fixtures[0].position.copy(local(a));
      fixtures[0].intensity = fixtures[0].userData.power * (1 + 1.5 * clamp((-pitch - 0.35) / 0.4, 0, 1));
      fixtures[1].intensity = 0.03 + 0.03 * blink;

      // Eyelids and blurred vision. Dizziness clears as you sit up.
      const open = taken < 0 ? parted(t) : 1 - ease(clamp((t - taken - 0.95) / 0.3, 0, 1)),
        blur = t < 6.2 ? (1 - ease(clamp((t - 2.6) / 3.4, 0, 1))) * 11 + (1 - open) * 4 : fired >= 0 ? Math.max(0, 2.2 - reload * 3) : 0;
      const shut = (1 - open) * 56;
      upperLid.style.transform = `translateY(${shut - 100}%)`;
      lowerLid.style.transform = `translateY(${100 - shut}%)`;
      haze.style.opacity = t < 8 ? 0.6 * (1 - ease(clamp((t - 3.5) / 4.5, 0, 1))) : 0.35 * kick;
      canvas.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : '';
      skipHint.style.opacity = t > 1 && t < RETRY - 0.5 ? 0.6 : 0;
      return reload > 2.45;
    },
    // Headlight bounce from ahead and a street-lamp rim from behind.
    light(rim, spot) {
      rim.position.copy(local(b.set(-1.75, 1.85, 0.75)));
      spot.position.copy(local(b.set(-0.98, 1.02, -2.1)));
      spot.target.position.copy(local(b.set(-1.02, 1.12, 0)));
    },
    // Bitten through: the caller takes over with the death scene.
    get lost() {
      return taken >= 0 && t - taken > 1.35;
    },
    get attacking() {
      return t > IMPACT - 0.1;
    },
    get time() {
      return t;
    },
    set time(v) {
      t = v;
    },
  };
  start(false);
  return api;
}
