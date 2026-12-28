import * as T from 'three';
import { batch, toilet, ROOM } from '../systems/Suite.js';
import { alleyHalf } from '../world.js';
import { lightingFixtures } from '../graphics.js';
import { apartment } from './Apartment.js';
import { bunker } from './Bunker.js';
import { depths } from './Depths.js';
import { hall } from './Hall.js';
import { lab } from './Lab.js';
import { market } from './Market.js';
import { studio } from './Studio.js';
import { materials, sign } from './Kit.js';

// Doors to the hidden places, and the one you are currently inside.
const builders = { bunker, studio, apartment, lab, depths, exchange: hall, market };
export const names = { bunker: 'The Bunker', studio: 'RUULA Records', apartment: 'Apartment 665', lab: 'Floor 13', depths: 'The Sewer', toilet: 'Golden toilet', developer: 'Developer room', subway: 'Hollow Park station', passenger: 'The Passenger', airdrop: 'Airdrop', gravity: 'Gravity-9' };
export function places(scene, w, hotel) {
  const built = {}, found = new Set(), doors = [];
  const { world, nav, g } = w, lane = alleyHalf - 0.16;
  // --- Ways in from the street ------------------------------------------------------
  function way(place, x, z, yaw, title, build, reach = 1.7) {
    const root = new T.Group(), k = batch(3), m = materials();
    root.position.set(x, nav.floor(x, z), z);
    root.rotation.y = yaw;
    build({ box: (a, ...r) => k.box(m[a] ?? a, ...r), add: (a, ...r) => k.add(m[a] ?? a, ...r), rod: (a, ...r) => k.rod(m[a] ?? a, ...r), root });
    root.add(k.end());
    scene.add(root);
    // Where you stand: a step out from the leaf.
    const at = new T.Vector3(x + Math.sin(yaw) * 0.9, root.position.y, z + Math.cos(yaw) * 0.9);
    const door = { place, root, at, title, reach, yaw };
    doors.push(door);
    return door;
  }
  const lampAt = (x, y, z, color, power, range) => {
    const l = lightingFixtures.fixture(color, power, range);
    l.position.set(x, y, z);
    world.lights.fixture(l);
  };
  // A round hatch let into the alley floor. The wheel on top is stiff but it turns.
  const HATCH = { x: 168.7, z: 44 }, lid = new T.Group(), wheel = new T.Group();
  const hatch = way('bunker', HATCH.x, HATCH.z, -Math.PI / 2, 'Turn the wheel', ({ box, add, rod, root }) => {
    add('cast', new T.RingGeometry(0.56, 0.95, 64).rotateX(-Math.PI / 2), 0, 0.026, 0);
    add('steel', new T.LatheGeometry([[0.5, 0], [0.66, 0], [0.66, 0.09], [0.6, 0.12], [0.5, 0.12]].map((q) => new T.Vector2(...q)), 72));
    add('screen', new T.CircleGeometry(0.51, 64).rotateX(-Math.PI / 2), 0, 0.03, 0);
    for (let i = 0; i < 8; i++) rod('dark', Math.sin(i * 0.785) * 0.78, 0.04, Math.cos(i * 0.785) * 0.78, 0.035, 0.03);
    for (const s of [-1, 1]) box('hazard', s * 1.08, 0.022, 0, 0.12, 0.01, 1.9, 0);
    for (let i = 0; i < 2; i++) rod('steel', 0, 0.034, 0.36, 0.014, 0.42, 'x');
    const top = batch(3), m = materials();
    top.turn(m.dark, [[0, 0.07], [0.5, 0.07], [0.6, 0.02], [0.6, 0], [0, 0]], 0, 0, 0.6, 72);
    for (let i = 0; i < 10; i++) top.rod(m.steel, Math.sin(i * 0.628) * 0.5, 0.075, Math.cos(i * 0.628) * 0.5 + 0.6, 0.026, 0.03);
    top.box(m.steel, 0, 0.0, -0.03, 0.34, 0.1, 0.1, 0.02);
    lid.position.set(0, 0.12, -0.6);
    lid.add(top.end());
    const spin = batch(3);
    spin.add(m.hazard, new T.TorusGeometry(0.27, 0.024, 16, 64).rotateX(Math.PI / 2), 0, 0.1, 0);
    for (let i = 0; i < 3; i++) spin.rod(m.hazard, 0, 0.1, 0, 0.016, 0.54, 'x', 12);
    for (let i = 0; i < 3; i++) spin.box(m.hazard, 0, 0.1, 0, 0.52, 0.026, 0.03, 0.01, (i * Math.PI) / 3);
    spin.rod(m.steel, 0, 0.05, 0, 0.04, 0.12);
    wheel.position.set(0, 0.07, 0.6);
    wheel.add(spin.end());
    lid.add(wheel);
    root.add(lid);
  });
  hatch.at.set(HATCH.x - 1.15, hatch.root.position.y, HATCH.z);
  hatch.reach = 1.5;
  // Turn the wheel, heave the lid back, and go down the ladder.
  hatch.open = () => {
    let inside = false;
    const base = hatch.root.position, from = w.camera.position.clone(), look = w.camera.quaternion.clone(), aim = new T.Object3D(), ease = (x) => T.MathUtils.smoothstep(x, 0, 1);
    const swap = () => {
      if (inside) return;
      inside = true;
      lid.rotation.x = 0;
      w.cross('bunker', hatch);
    };
    w.play({
      length: 8.6,
      update(t, dt, cam) {
        cam.up.set(0, 1, 0);
        if (t < 5.3) {
          const near = ease(t / 0.9), down = ease((t - 4.1) / 1.2);
          for (const at of [0.7, 1.35, 2]) if (w.crossed(t, dt, at)) w.sound.cue('creak');
          if (w.crossed(t, dt, 2.7)) w.sound.cue('latch');
          if (w.crossed(t, dt, 3.9)) w.sound.cue('slam');
          for (const at of [4.3, 4.75, 5.1]) if (w.crossed(t, dt, at)) w.sound('rung', w.p);
          // Each pull moves it a third of a turn, and it sticks between them.
          wheel.rotation.y = [0.7, 1.35, 2].reduce((a, s) => a + ease((t - s) / 0.55), 0) * 2.1;
          lid.rotation.x = -ease((t - 2.8) / 1.15) * 1.75;
          aim.position.set(base.x - 0.95 + 0.95 * down, base.y + 1.45 - 0.95 * down, base.z);
          aim.lookAt(base.x + 0.02 + (down ? 0.2 * down : 0), base.y + 0.05 - down * 2.4, base.z);
          aim.rotateY(Math.PI);
          cam.position.lerpVectors(from, aim.position, near);
          cam.quaternion.slerpQuaternions(look, aim.quaternion, near);
          cam.fov = 62;
          w.stage(new T.Vector3(base.x - 1, base.y + 2.3, base.z + 0.8), 0xffd9a0, 9, 6);
          return;
        }
        swap();
        const o = built.bunker, k = ease((t - 5.3) / 2.1), turn = ease((t - 7.2) / 1.3);
        for (const at of [5.7, 6.15, 6.6, 7.05]) if (w.crossed(t, dt, at)) w.sound('rung', w.p);
        const y = T.MathUtils.lerp(4.4, 1.58, k) + Math.abs(Math.sin(t * 7)) * 0.03 * (1 - turn);
        cam.position.copy(o.at(0, T.MathUtils.lerp(6.86, 6.6, turn), y));
        cam.rotation.set(-0.35 * (1 - turn) - 0.03, Math.PI * (1 - turn), Math.sin(t * 7) * 0.02 * (1 - turn), 'YXZ');
        cam.fov = 75;
        w.stage(o.at(0, 5.6, 2.2), 0xffe6c4, 10, 6);
      },
      done() {
        swap();
        if (w.car.state.model !== 'Lamborghini' && !built.bunker.gone) w.say('Someone is down here'), (w.g.message = 3);
      },
    });
  };
  // A lit blade over the door, readable from either end of the alley.
  for (const s of [-1, 1]) {
    const blade = sign('PRIVATE GARAGE', { w: 1.9, h: 0.42, lit: 2.1, ink: '#ffc860', back: '#0b0a08', font: '300 78px Inter,Helvetica,Arial' });
    blade.position.set(166 + lane - 1.02, 3.35, 44 + s * 0.02);
    blade.rotation.y = s > 0 ? 0 : Math.PI;
    scene.add(blade);
  }
  lampAt(166 + lane - 1.1, 2.9, 44, 0xffc060, 26, 9);
  // The Harbor Exchange is no secret: its front doors are simply unlocked.
  const steps = world.exchange.door;
  way('exchange', steps.x, steps.z, 0, 'Enter the Harbor Exchange', () => {}, 1.9);
  // Aisle 6 Market fills a shopfront on the eastern avenue.
  const front = { x: 0, z: 60 }, probe = new T.Ray(new T.Vector3(), new T.Vector3(-1, 0, 0));
  for (const dz of [-5.5, -3, 0, 3, 5.5]) front.x = Math.max(front.x, 226 - nav.distance((probe.origin.set(226, 1.2, front.z + dz), probe), 30));
  // It stands proud of the building's columns, under its own awning.
  front.x += 2.5;
  nav.obstacle(front.x - 1.2, front.z, 2.6, 13, 4.2);
  const shopfront = way('market', front.x + 0.1, front.z, Math.PI / 2, 'Enter the supermarket', ({ box, rod, root }) => {
    box('cream', 0, 2.1, 0, 13, 4.2, 0.16, 0.01);
    for (const s of [-1, 1]) {
      box('cold', s * 3.95, 1.75, 0.07, 4.5, 2.3, 0.02, 0);
      box('glass', s * 3.95, 1.75, 0.12, 4.6, 2.4, 0.012, 0);
      for (let i = 0; i < 4; i++) box('steel', s * (1.7 + i * 1.5), 1.75, 0.13, 0.07, 2.5, 0.08, 0.01);
      for (const y of [0.55, 2.98]) box('steel', s * 3.95, y, 0.13, 4.7, 0.08, 0.1, 0.01);
      box('navy', s * 3.95, 0.26, 0.12, 4.8, 0.52, 0.12, 0.01);
      // Shelves of stock against the light, and a leaf of the sliding door.
      for (const y of [1, 1.6, 2.2]) for (let i = 0; i < 16; i++) box(['red', 'olive', 'teal', 'hazard'][(i * 3 + Math.round(y * 5)) % 4] === 'red' ? 'rust' : ['navy', 'olive', 'teal', 'hazard'][(i * 3 + Math.round(y * 5)) % 4], s * (1.95 + i * 0.27), y, 0.085, 0.17, 0.3 + (i % 3) * 0.05, 0.02, 0.004);
      box('cold', s * 0.68, 1.3, 0.075, 1.28, 2.5, 0.02, 0);
      box('glass', s * 0.68, 1.3, 0.12, 1.3, 2.56, 0.012, 0);
      for (const e of [0.03, 1.33]) box('steel', s * e, 1.3, 0.14, 0.06, 2.6, 0.06, 0.01);
      rod('steel', s * 0.16, 1.2, 0.2, 0.014, 0.6);
    }
    box('dark', 0, 2.72, 0.14, 2.9, 0.18, 0.14, 0.02);
    box('navy', 0, 3.62, 0.16, 12.6, 0.92, 0.22, 0.03);
    box('rust', 0, 3.1, 0.62, 12.6, 0.08, 1.1, 0.02);
    for (let i = 0; i < 21; i++) box(i % 2 ? 'enamel' : 'rust', -6 + i * 0.6, 2.98, 1.16, 0.6, 0.3, 0.02, 0.006);
    const name = sign('AISLE 6 MARKET', { w: 6.6, h: 0.72, lit: 2.2, px: 1024, font: '300 100px Inter,Helvetica,Arial' });
    name.position.set(0, 3.62, 0.29);
    root.add(name);
  }, 2);
  lampAt(front.x + 1.8, 2.8, front.z, 0xe4efff, 34, 11);
  way('studio', -46 - lane, 30, Math.PI / 2, 'Go down to the studio', ({ box, add, rod, root }) => {
    box('dark', 0, 1.12, 0, 1.1, 2.24, 0.12, 0.012);
    box('hide', 0, 1.12, 0.07, 0.92, 2.04, 0.03, 0.012);
    for (let i = 0; i < 24; i++) add('gold', new T.SphereGeometry(0.014, 14, 10), -0.36 + (i % 4) * 0.24, 0.3 + Math.floor(i / 4) * 0.33, 0.09);
    rod('gold', 0.38, 1.05, 0.12, 0.014, 0.4);
    add('red', new T.SphereGeometry(0.06, 24, 16), 0, 2.45, 0.12);
    const plate = sign('R.R.', { w: 0.3, h: 0.14, ink: '#c9a24a', font: '400 150px Georgia' });
    plate.position.set(0.78, 1.5, 0.05);
    root.add(plate);
  });
  lampAt(-46 - lane + 0.5, 2.6, 30, 0xff3a2a, 9, 5);
  way('apartment', -166 - lane, 34, Math.PI / 2, 'Enter apartment 665', ({ box, add, root }) => {
    box('rot', 0, 1.08, 0, 1, 2.16, 0.1, 0.012);
    for (const y of [0.55, 1.5]) box('rot', 0, y, 0.06, 0.68, 0.72, 0.03, 0.02);
    for (const s of [-1, 1]) box('slab', s * 0.62, 1.15, 0.04, 0.2, 2.3, 0.22, 0.014);
    box('slab', 0, 2.38, 0.04, 1.5, 0.22, 0.3, 0.02);
    box('slab', 0, 0.06, 0.4, 1.5, 0.12, 0.8, 0.02);
    add('gold', new T.SphereGeometry(0.03, 20, 14), 0.38, 1.02, 0.1);
    const plate = sign('665', { w: 0.34, h: 0.15, ink: '#b8a06a', font: '500 150px Georgia' });
    plate.position.set(0, 1.92, 0.066);
    root.add(plate);
  });
  lampAt(-166 - lane + 0.6, 2.7, 34, 0xffb060, 5, 5);
  // --- The manhole, somewhere on the avenue by the gun shop ----------------------------
  let hole = [64, 5];
  for (const [x, z] of [[4, 38], [4, 20], [-4, 34], [4, 112], [-4, 128], [116, 96], [60, 4]]) if (![[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]].some(([a, b]) => nav.blocked(x + a, z + b, 0.4))) {
    hole = [x, z];
    break;
  }
  const cover = new T.Group();
  const manhole = way('depths', hole[0], hole[1], 0, 'Open the manhole', ({ box, add, root }) => {
    add('screen', new T.CircleGeometry(0.44, 56).rotateX(-Math.PI / 2), 0, 0.022, 0);
    add('rust', new T.TorusGeometry(0.47, 0.035, 14, 72).rotateX(Math.PI / 2), 0, 0.022, 0);
    for (let i = 0; i < 6; i++) box('rust', -0.3 + i * 0.12, 0.034, 0, 0.032, 0.03, 2 * Math.sqrt(0.2 - (-0.3 + i * 0.12) ** 2), 0.006);
    // The lid sits in its ring until you drag it clear.
    const top = batch(3), iron = materials().rust, dark = materials().screen;
    top.add(iron, new T.CylinderGeometry(0.46, 0.46, 0.05, 56));
    for (const r of [0.2, 0.34, 0.43]) top.add(iron, new T.TorusGeometry(r, 0.01, 8, 56).rotateX(Math.PI / 2), 0, 0.027, 0);
    for (const s of [-1, 1]) top.box(dark, s * 0.09, 0.0262, 0, 0.1, 0.002, 0.034, 0);
    for (let i = 0; i < 12; i++) top.box(iron, Math.sin(i * 0.5236) * 0.27, 0.03, Math.cos(i * 0.5236) * 0.27, 0.03, 0.012, 0.1, 0.003, i * 0.5236);
    cover.add(top.end());
    cover.position.y = 0.05;
    root.add(cover);
  }, 1.9);
  let lifted = 0, lifting = false;
  manhole.open = () => {
    if (lifted >= 1) return w.go('depths', manhole);
    if (lifting) return;
    lifting = true;
    w.act('door');
    w.sound.cue('drag');
  };
  manhole.at.set(hole[0], manhole.root.position.y, hole[1]);
  const stare = new T.Group(), glowMat = new T.MeshBasicMaterial({ color: 0, transparent: true, blending: T.AdditiveBlending });
  for (const s of [-1, 1]) {
    const m = new T.Mesh(new T.SphereGeometry(0.03, 24, 16), glowMat);
    m.scale.set(1.25, 0.4, 0.85);
    m.position.x = s * 0.09;
    m.layers.set(1);
    stare.add(m);
  }
  stare.position.y = 0.04;
  manhole.root.add(stare);
  // --- In the hotel: a button beside the dead lifts, and a very good toilet ----------------
  const LIFT = 5, call = new T.Group(), kit = batch(3), mat = materials();
  kit.box(mat.gold, 0, 0, 0, 0.012, 0.1, 0.07, 0.004);
  kit.add(mat.dark, new T.CylinderGeometry(0.016, 0.018, 0.014, 32).rotateZ(Math.PI / 2), 0.01, 0, 0);
  call.add(kit.end());
  call.position.set(world.hotel.x - 3.37, hotel.heightOf(LIFT) + 1.22, world.hotel.z + 0.74);
  scene.add(call);
  const throne = new T.Group(), cast = batch(3), gold = mat.gold, home = hotel.home;
  toilet(cast, gold);
  throne.add(cast.end({ flip: home.flip ? ROOM.w : 0 }));
  throne.scale.set(1, 1.004, 1);
  home.group.add(throne);
  // The plain one sits exactly where this does, so swell it a few millimetres.
  throne.traverse((o) => {
    if (!o.isMesh) return;
    const { position, normal } = o.geometry.attributes;
    for (let i = 0; i < position.count; i++) position.setXYZ(i, position.getX(i) + normal.getX(i) * 0.006, position.getY(i) + normal.getY(i) * 0.006, position.getZ(i) + normal.getZ(i) * 0.006);
  });
  const seat = home.spot(0.95, 0.75);
  let flushed = false, current = null, currentName = '', back = null, wink = 0;

  function enter(name, door) {
    const fresh = !built[name];
    if (fresh) {
      built[name] = builders[name](w);
      scene.userData.tune?.();
    }
    back = door;
    current = built[name];
    currentName = name;
    discover(name);
    current.show(true);
    scene.userData.tone = current.tone;
    nav.deck = { lo: 0, hi: current.hi };
    const { x, z, yaw } = current.entry;
    w.p.copy(current.at(x, z));
    w.face(yaw, -0.03);
    if (current.boss) g.boss = current.boss;
    if (current.residents) w.horde.lodge(w.p, current.residents);
    current.arrive?.();
  }
  function leave() {
    if (!current) return null;
    current.leave?.();
    current.show(false);
    if (current.boss) {
      g.boss = w.demon;
      document.getElementById('boss').hidden = true;
      if (current.boss.active) current.boss.reset();
    }
    scene.userData.tone = null;
    nav.deck = null;
    current = null;
    currentName = '';
    return back;
  }
  function discover(name) {
    if (found.has(name) || !names[name]) return;
    found.add(name);
  }
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const title = (s) => (typeof s.title === 'function' ? s.title() : s.title);
  // The nearest thing worth pressing X for, as { text, act }.
  function reach(p) {
    if (current) {
      const o = current;
      let best = null, near = Infinity;
      for (const s of o.spots) {
        if (!s.shown()) continue;
        const d = flat(s.at, p);
        if (d < s.reach && d < near) {
          near = d;
          best = { text: title(s), act: s.act };
        }
      }
      for (const e of o.exits ?? [o.exit]) {
        const d = flat(o.at(e.x, e.z), p);
        if (d < e.reach && d < near) {
          near = d;
          best = o.locked ? { text: o.locked, act: () => w.sound.cue('locked') } : { text: o.exitTitle ?? 'Leave', act: () => w.go(null, back) };
        }
      }
      return best;
    }
    if (hotel.level) {
      if (hotel.level === LIFT && Math.hypot(p.x - call.position.x, p.z - call.position.z) < 1.15) return { text: 'Press the unmarked button', act: () => w.go('lab', { hotel: LIFT, at: new T.Vector3(world.hotel.x - 2.4, 0, world.hotel.z + 0.74) }) };
      if (hotel.level === 2 && !flushed && flat(seat, p) < 1.2)
        return {
          text: 'Flush the golden toilet',
          act() {
            flushed = true;
            discover('toilet');
            w.act('take');
            w.sound('splash', p);
            w.sound.cue('jackpot');
            const from = g.coins;
            for (let i = 1; i <= 25; i++) w.later(0.35 + i * 0.06, () => (g.coins += 2000));
            w.later(0.4, () => w.announce('The $1 Million Toilet', '+50,000 coins', 4));
            void from;
          },
        };
      return null;
    }
    for (const d of doors) if (flat(d.at, p) < d.reach) return { text: d.title, act: () => (d.open ? d.open() : w.go(d.place, d)) };
    return null;
  }
  return {
    call, doors, built, found, names, reach, enter, leave, discover, hatch, manhole, shopfront,
    get current() {
      return current;
    },
    get name() {
      return currentName;
    },
    get hole() {
      return hole;
    },
    update(dt, t, camera) {
      if (current) {
        nav.deck = { lo: 0, hi: current.hi };
        current.update(dt, t, camera);
        if (currentName === 'lab' && w.p.z < -6.3) discover('developer');
        if (currentName === 'depths' && w.p.z < -29) discover('subway');
        return;
      }
      call.visible = hotel.level === LIFT;
      throne.visible = hotel.level === 2;
      // Heave, tip, and slide it off to one side.
      if (lifting) {
        lifted = Math.min(1, lifted + dt / 1.5);
        const up = Math.sin(Math.min(1, lifted * 1.25) * Math.PI), out = T.MathUtils.smoothstep(lifted, 0.15, 0.95);
        cover.position.set(out * 0.88, 0.05 + up * 0.13, out * 0.2);
        cover.rotation.set(0, out * 0.7, -up * 0.3 + out * 0.05);
        if (lifted === 1) {
          lifting = false;
          manhole.title = 'Climb into the manhole';
          w.sound.cue('thud');
        }
      }
      stare.position.y = lifted > 0.4 ? 0.04 : 0.082;
      // Something under the grate looks back, blinks, and sinks if you come too near.
      const d = flat(manhole.at, camera.position), near = d < 26 && !hotel.level;
      stare.visible = near;
      if (!near) return;
      wink = (wink + dt) % 5.3;
      const open = (wink > 0.12 ? 1 : 0.05) * T.MathUtils.smoothstep(d, 1.3, 2.6);
      stare.children.forEach((m) => (m.scale.y = 0.4 * Math.max(0.02, open)));
      stare.rotation.y = Math.atan2(camera.position.x - manhole.at.x, camera.position.z - manhole.at.z);
      glowMat.color.setRGB(3.4 * open, 1.5 * open, 4.6 * open);
    },
    reset(fresh) {
      for (const o of Object.values(built)) o.reset();
      flushed = false;
      lifted = 0;
      lifting = false;
      manhole.title = 'Open the manhole';
      cover.position.set(0, 0.05, 0);
      cover.rotation.set(0, 0, 0);
      if (fresh) found.clear();
    },

  };
}
