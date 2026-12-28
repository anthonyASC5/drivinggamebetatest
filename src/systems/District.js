import { breathe } from './Pace.js';
import { pressBodies } from './Fleet.js';
import { lightingFixtures } from '../graphics.js';
import { parrot } from './Parrot.js';
import { shopfront } from './Gunshop.js';
import { armory } from './Armory.js';
import { worldGun } from '../weapons/Arsenal.js';
import { melee } from '../weapons/Catalog.js';
import { catalog, wreckModel } from './Fleet.js';
import { carLot } from './CarLot.js';
import { footprint, traffic, movableFleet } from './Traffic.js';
import { alleyHalf, canvasMap } from '../world.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from 'three';
import { batch } from './Suite.js';

// Lightweight street props share geometry and materials across the district.
export async function district(scene, make, world, nav, car, fire, hotel) {
  const prop = (name, parent) => {
    const gun = worldGun(name);
    parent.add(gun);
    gun.visible = true;
    return gun;
  };
  const fleet = movableFleet(nav);
  const cube = new T.BoxGeometry(),
    palette = new Map(),
    sites = [];
  function box(root, color, x, y, z, w, h, d) {
    if (!palette.has(color)) palette.set(color, new T.MeshStandardMaterial({ color, roughness: 0.8 }));
    const mesh = new T.Mesh(cube, palette.get(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.layers.set(1);
    root.add(mesh);
    return mesh;
  }
  function site(kind, x, z, title, y = nav.floor(x, z)) {
    const root = new T.Group();
    root.position.set(x, y, z);
    scene.add(root);
    const item = { kind, root, title };
    sites.push(item);
    return item;
  }
  // A moulded first-aid case: ribbed shell, latches, handle and a lit cross.
  const kitParts = medkit();
  const halo = new T.MeshBasicMaterial({
    color: 0x6b0f0c,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    map: canvasMap(64, 64, (c) => {
      const glow = c.createRadialGradient(32, 32, 3, 32, 32, 32);
      glow.addColorStop(0, '#fff');
      glow.addColorStop(0.4, '#666');
      glow.addColorStop(1, '#000');
      c.fillStyle = glow;
      c.fillRect(0, 0, 64, 64);
    }),
  });
  const pale = halo.clone();
  pale.color.set(0x5c5140);
  const haloShape = new T.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2);
  function lifePack(root) {
    const model = new T.Group();
    for (const [geometry, material] of kitParts) {
      const mesh = new T.Mesh(geometry, material);
      mesh.layers.set(1);
      model.add(mesh);
    }
    root.add(model);
    return model;
  }
  const corners = world.corners.filter((c) => !nav.blocked(c.x, c.z));
  // Place supplies at reachable facade corners, with a white inset cross.
  for (let i = 0; i < corners.length; i += Math.max(1, Math.floor(corners.length / 9))) {
    const c = corners[i];
    lifePack(site('med', c.x, c.z, 'Take life pack').root);
  }
  function actor(root, id, pose, x, y, z) {
    const npc = make(id);
    root.add(npc.root);
    npc.root.position.set(x, y, z);
    npc.detail(1);
    npc.play(pose, 0.5);
    return npc.root;
  }
  for (const pole of world.brokenPoles) {
    const corpse = actor(scene, 'medium', 'fall', pole.x, 1.7, pole.z);
    corpse.rotation.z = 1.12;
    corpse.rotation.x = 0.28;
  }
  // Crates hug one wall so people and cars can pass.
  for (const [i, lane] of [46, -46, 166, -166].entries()) {
    const x = lane - Math.sign(lane) * (alleyHalf - 1.4);
    const laneZ =
      i === 0 ? 18 : [18, 46, 74].filter((z) => !nav.blocked(x, z, 1))[Math.floor(Math.random() * 3)];
    const z = laneZ ?? 18;
    const { root } = site(
      i === 0 ? 'bird' : 'loot',
      x,
      z,
      i === 0 ? 'Approach parrot' : i % 2 ? 'Take AK-47' : 'Take Desert Eagle',
    );
    box(root, 0x30453f, 0, 0.66, 0, 1.8, 1.2, 1.1);
    box(root, 0x1d2826, 0, 1.29, 0, 1.94, 0.12, 1.2);
    nav.obstacle(x, z, 1.8, 1.1, 1.35);
    const drop = prop(i % 2 ? 'AK-47' : 'Desert Eagle', root);
    drop.rotation.z = Math.PI / 2;
    drop.position.set(0, i === 0 ? 1.39 : 0.12, i === 0 ? 0 : 1);
    root.userData.drop = drop;
    if (!i) {
      const bird = parrot();
      bird.root.position.set(0, 0, 0);
      const perch = new T.Group();
      perch.position.y = 1.35;
      perch.rotation.y = -0.5;
      root.add(perch);
      perch.add(bird.root);
      root.userData.bird = bird;
      root.userData.perch = perch;
    }
  }
  // Keep a single interior outside the street simulation footprint.
  // The shopfront sits on the lane's east wall, facing west.
  await breathe();
  const door = site('door', 46 + alleyHalf - 0.8, 30, 'Enter gunshop');
  door.root.rotation.y = -Math.PI / 2;
  shopfront(door.root);
  const shopLamp = lightingFixtures.storefront();
  shopLamp.position.copy(door.root.position);
  shopLamp.position.x -= 1.3;
  shopLamp.position.y += 2.75;
  world.lights.fixture(shopLamp);
  nav.obstacle(door.root.position.x + 0.45, 30, 0.9, 6, 3.5);
  const people = [];
  // Someone who idles, follows you with their eyes, and acts when asked to.
  function cast(root, name, rest, near = 'talk') {
    const npc = make(name);
    root.add(npc.root);
    let act = null, left = 0;
    npc.play(rest, 0.01);
    return {
      npc,
      root,
      speaking: 0,
      perform(name) {
        act = name;
        left = npc.length(name);
        npc.play(name, 0, true);
      },
      live(dt, eye) {
        if (act && (left -= dt) <= 0) act = null;
        this.speaking = Math.max(0, this.speaking - dt);
        npc.play(act ?? (this.speaking ? near : rest), dt);
        npc.watch(eye, dt, 8, act ? 0.7 : 1);
      },
    };
  }
  for (const [kind,lane] of [['Kate',-46],['Shifu',74]]) {
    const z = (kind === 'Kate' ? 60 : 180) + (Math.random() - 0.5) * 25;
    const person = site(kind,lane+2,z,'Talk to ' + kind);
    person.root.rotation.y = Math.PI / 2;
    people.push((person.cast = cast(person.root, kind.toLowerCase(), 'stand')));
    const lantern = lightingFixtures.alleyLantern();
    lantern.position.copy(person.root.position);
    lantern.position.x -= 1.2;
    lantern.position.z += 0.55;
    lantern.position.y += 0.8;
    world.lights.fixture(lantern);
    box(person.root, 0x393934, .55, .27, 1.2, .19, .54, .19);
    const mantle = box(person.root, 0xffbd79, .55, .62, 1.2, .14, .18, .14);
    mantle.material.emissive.setHex(0xcc8944);
    box(person.root, 0x393934, .55, .73, 1.2, .22, .05, .22);
  }
  await breathe();
  const mystery = site('mystery',46,38,'Roll mystery box · 3,000 coins');
  box(mystery.root,0x433b30,0,.39,0,1.25,.74,.68);
  const lid = new T.Group();
  lid.position.set(0,.79,-.35);
  mystery.root.add(lid);
  box(lid,0x624b35,0,0,.35,1.3,.14,.71);
  mystery.reveal = 0;
  for (const x of [-.48,.48]) box(mystery.root,0x96724a,x,.44,0,.07,.86,.73);
  const rune = box(mystery.root,0x68ddc9,0,.46,.35,.22,.13,.025);
  rune.material.emissive.setHex(0x338779);
  nav.obstacle(46,38,1.25,.7,.86);
  await breathe();
  const shop = armory(scene, make);
  for (const light of shop.lights) world.lights.fixture(light);
  const {base, marksman} = world.exchange;
  const ladder = site('ladder', base.x, base.z, 'Climb rooftop ladder');
  const perch = marksman.clone().sub(base);
  // He covers the park from behind the sandbags.
  const lookout = new T.Group();
  lookout.position.copy(perch);
  lookout.rotation.y = Math.PI;
  ladder.root.add(lookout);
  const sniper = cast(lookout, 'marksman', 'overwatch', 'overwatch');
  people.push(sniper);
  const long = worldGun('Sniper');
  long.position.set(0.1, 0.9, -0.42);
  lookout.add(long);
  // Undercover units: the tailgate faces the player's approach, the engine burns.
  for (const [x, baseZ] of [
    [115, 32],
    [-5, -139],
    [-124, 70],
  ]) {
    const z = baseZ + (Math.random() - 0.5) * 14;
    const item = site('armor', x, z, 'Search undercover car');
    // Rarely empty-handed: some units also carry a service rifle.
    item.rifle = Math.random() < 0.6;
    const { root } = wreckModel('Tahoe', { front: false, seed: x });
    root.position.z = -2.75;
    item.root.add(root);
    for (const side of [-1, 1]) box(item.root, side < 0 ? 0xc8201c : 0x1c4fd0, side * 0.3, 1.52, -4, 0.42, 0.07, 0.12);
    const parts = footprint(nav, x, z - 2.75, 0, catalog.Tahoe.w, catalog.Tahoe.l, 1.9);
    const flame = fire.add(new T.Vector3(x, item.root.position.y + 0.95, z - 4.6), 1.25, 0.6, 0.5);
    fleet.attach(item.root, parts, flame);
  }
  await breathe();
  await pressBodies();
  const yard = carLot(scene, world, nav, fleet, site);
  // The gold Huracán is under this alley; see places/Bunker.js. This marks the door.
  const vault = site('vault', 166, 44, '');
  vault.name = 'Lamborghini';
  vault.reach = -99;

  // What the guests left behind. Blunt and bladed weapons are spread through the
  // building, the first of them never far from where you wake.
  const estate = [];
  // Enough medkits for every bathroom that might hold one.
  const kits = Array.from({ length: 26 }, () => {
    const item = site('med', world.hotel.x, world.hotel.z, 'Take medkit', 0);
    item.root.visible = false;
    lifePack(item.root);
    return item;
  });
  const lie = (kind, floors, extra = {}) => estate.push({ kind, floors, ...extra });
  // The bat is on your own bed, where you cannot miss it.
  lie('Bat', [7], { bed: true });
  lie('Knife', [6, 7]);
  lie('Crowbar', [5, 6]);
  lie('Karambit', [4, 5]);
  lie('Crowbar', [3]);
  lie('Bat', [4, 8]);
  lie('Knife', [3, 5]);
  lie('P90', [8, 9]);
  lie('Sniper', [10]);
  lie('M4', [9, 10]);
  for (const f of [3, 5, 6, 8, 9, 10]) lie('ammo', [f]);
  for (const f of [4, 9]) lie('armor', [f]);
  for (const f of [3, 4, 5, 6, 8, 10]) lie('coins', [f]);
  await breathe();
  for (const o of estate) {
    const { kind } = o;
    o.coins = kind === 'coins' ? 100 * (1 + Math.floor(Math.random() * 4)) : 0;
    const title = { med: 'Take medkit', armor: 'Take body armor', ammo: 'Take ammunition', coins: 'Take ' + o.coins + ' coins' }[kind];
    const item = (o.item = site(kind === 'med' ? 'med' : 'cache', world.hotel.x, world.hotel.z, title ?? 'Take ' + kind, 0));
    Object.assign(item, { loot: kind, coins: o.coins, indoors: true });
    dress(item.root, kind);
    item.root.visible = false;
  }
  function dress(root, kind) {
    if (kind === 'med') return lifePack(root);
    const model = new T.Group();
    root.add(model);
    if (kind === 'armor') model.add(vest());
    else if (kind === 'ammo') model.add(ammoBox());
    else if (kind === 'coins') model.add(purse());
    else {
      const gun = prop(kind, model);
      gun.rotation.z = Math.PI / 2;
      gun.position.y = melee(kind) ? 0.03 : 0.045;
    }
    return model;
  }
  // Scatter everything again for a new run.
  function stock() {
    const cabinets = hotel.cabinets();
    for (const [i, item] of kits.entries()) {
      const spot = cabinets[i];
      item.used = !spot;
      item.floor = spot?.floor ?? -1;
      if (!spot) continue;
      item.root.position.copy(spot.at);
      item.root.rotation.y = Math.random() * 6.28;
    }
    for (const { item, floors, bed } of estate) {
      if (bed) {
        item.used = false;
        item.floor = floors[0];
        item.root.position.copy(hotel.home.spot(4.5, 4.1)).setY(hotel.heightOf(item.floor) + 0.64);
        item.root.rotation.y = 0.9;
        continue;
      }
      const floor = floors[Math.floor(Math.random() * floors.length)], spot = hotel.hide(floor) ?? floors.map((f) => hotel.hide(f)).find(Boolean);
      item.used = !spot;
      if (!spot) continue;
      item.floor = spot.floor;
      item.root.position.copy(spot.at);
      item.root.rotation.y = Math.random() * 6.28;
    }
    storey();
  }
  // Alex got as far as the half landing below the seventh floor.
  const alex = site('Alex', hotel.landing.x, hotel.landing.z, 'Talk to Alex', hotel.landing.y);
  alex.floor = 6;
  alex.floors = [6, 7];
  alex.reach = 0.9;
  alex.root.rotation.y = Math.PI;
  alex.cast = cast(alex.root, 'alex', 'wounded', 'wounded');
  people.push(alex.cast);
  await breathe();
  const streets = traffic(
    scene,
    world,
    nav,
    car,
    fire,
    sites.filter((o) => ['armor', 'vehicle', 'ladder', 'door', 'vault'].includes(o.kind)).map((o) => o.root.position), fleet,
  );
  // Only the storey being visited shows its loot.
  function storey() {
    for (const item of sites) if (item.floor) item.root.visible = !item.used && hotel.shows(item);
  }
  stock();
  const where = new T.Vector3();
  let beat = 0;
  // Washing left out on lines across the lanes, and pennants on the park gates.
  await breathe();
  const line = new T.MeshStandardMaterial({ color: 0x25211c, roughness: 1 });
  for (const [i, x] of [46, -46, 166, -166].entries())
    for (const z of [i ? 27 : 47, 66]) {
      const y = 4.7 + (i % 2) * 0.5, span = alleyHalf * 2;
      const rope = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, span, 5).rotateZ(Math.PI / 2), line);
      rope.position.set(x, y, z);
      rope.layers.set(1);
      scene.add(rope);
      const tints = ['#8f8a7c', '#5d6672', '#6d3b35', '#77765f'];
      for (let k = 0; k < 3; k++) {
        const w = 0.9 + ((i + k) % 3) * 0.25, cx = x + (k - 1) * Math.min(1.55, span * 0.3);
        world.fabric.sheet({
          width: w, height: 1.5 + (k % 2) * 0.5, cols: 7, rows: 11, tint: tints[(i + k) % 4], reach: 34,
          anchor: (u, v, out) => out.set(cx + (u - 0.5) * w, y - v * (1.5 + (k % 2) * 0.5), z),
          pinned: (a, b, n) => b === 0 && (a === 0 || a === n || a === Math.round(n / 2)),
        });
      }
    }
  for (const side of [-1, 1])
    for (const post of [-1, 1]) {
      const x = world.park.x + post * (world.park.gate + 1.5), z = world.park.z + side * (world.park.half + 0.85);
      world.fabric.sheet({
        width: 0.9, height: 2.3, cols: 6, rows: 14, tint: '#5b1512', reach: 60,
        anchor: (u, v, out) => out.set(x + (u - 0.5) * 0.9, 3.35 - v * 2.3, z),
        pinned: (a, b) => b === 0,
      });
    }
  // Drops are pooled by kind; the oldest of a kind is recycled when ten lie about.
  const drops = [];
  function drop(at, kind = 'med', extra = {}) {
    const same = drops.filter((o) => o.loot === kind);
    let item = same.find((o) => o.used);
    if (!item && same.length < 10) {
      item = site(kind === 'med' ? 'med' : 'cache', at.x, at.z, kind === 'med' ? 'Take medkit' : kind === 'ammo' ? 'Take ammunition' : 'Take ' + kind);
      item.dropped = true;
      item.loot = kind;
      item.model = dress(item.root, kind);
      const glow = new T.Mesh(haloShape, kind === 'med' ? halo : pale);
      glow.position.y = 0.03;
      glow.layers.set(1);
      item.root.add(glow);
      drops.push(item);
    }
    if (!item) {
      item = same[0];
      drops.splice(drops.indexOf(item), 1);
      drops.push(item);
    }
    Object.assign(item, { rounds: null, build: null }, extra, { used: false, age: 0, shop: false });
    item.floor = hotel.level && hotel.inside(at.x, at.z) ? hotel.level : 0;
    item.root.position.set(at.x, nav.floor(at.x, at.z), at.z);
    item.root.rotation.y = Math.random() * 6.28;
    item.root.visible = true;
    return item;
  }
  function stepVehicles(dt, eye) {
    fleet.step(dt);
    for (const o of people) if (o.root.parent.visible && o.root.visible && o.root.getWorldPosition(where).distanceToSquared(eye) < 1600) o.live(dt, eye);
    for (const item of drops) {
      if (item.used) continue;
      // Tossed up from the body, one bounce, then a slow breathing glow.
      const t = (item.age += dt), hop = t < 0.5 ? 4 * t * (0.5 - t) * 3.4 : t < 0.78 ? 4 * (t - 0.5) * (0.78 - t) * 1.6 : 0;
      item.model.position.y = hop;
      item.model.rotation.set(Math.max(0, 0.5 - t) * 5, 0, Math.max(0, 0.5 - t) * 3);
    }
    halo.opacity = pale.opacity = 0.6 + 0.4 * Math.sin((beat += dt) * 3);
    if (mystery.reveal > 0) {
      mystery.reveal = Math.max(0, mystery.reveal - dt);
      lid.rotation.x = -1.05 * Math.sin(Math.PI * mystery.reveal);
    }
  }
  return { stepVehicles, drop, site, cast, people, sites, shop, yard, door, mystery, storey, stock, alex, sniper, estate, kits, traffic: streets };
}

// Merged by material, so a medkit costs three draws.
function merged(build) {
  const kit = batch(3);
  build(kit);
  return kit.end();
}
let cans, plates, purses;
// A steel ammunition can with its lid cracked open on a row of rounds.
const ammoBox = () => (cans ??= merged((k) => {
  k.box('olive', 0, 0.1, 0, 0.17, 0.19, 0.32, 0.012);
  k.box('olive', 0, 0.2, 0, 0.184, 0.024, 0.334, 0.008);
  for (const s of [-1, 1]) k.box('iron', s * 0.087, 0.1, 0, 0.008, 0.13, 0.22, 0.003);
  k.pipe('iron', [[0, 0.21, -0.08], [0, 0.262, -0.06], [0, 0.262, 0.06], [0, 0.21, 0.08]], 0.008, 10, 24);
  k.box('iron', 0, 0.13, 0.168, 0.05, 0.1, 0.016, 0.005);
  k.box('brass', 0.0875, 0.1, 0, 0.012, 0.05, 0.16, 0.002);
  for (let i = 0; i < 7; i++) {
    k.turn('brass', [[0, 0], [0.007, 0], [0.007, 0.034], [0.0045, 0.04], [0.0045, 0.045], [0.002, 0.058], [0, 0.06]], 0.13 + 0.02 * Math.sin(i * 4), 0.004, -0.12 + i * 0.036, 14);
  }
})).clone();
// A plate carrier laid flat.
const vest = () => (plates ??= merged((k) => {
  k.box('black', 0, 0.05, 0, 0.42, 0.08, 0.5, 0.035);
  k.box('iron', 0, 0.09, 0.03, 0.3, 0.03, 0.34, 0.014);
  for (const s of [-1, 1]) {
    k.box('black', s * 0.13, 0.05, -0.31, 0.09, 0.05, 0.2, 0.02);
    k.box('black', s * 0.25, 0.04, 0.1, 0.12, 0.045, 0.2, 0.018);
  }
  for (let i = 0; i < 3; i++) {
    k.box('black', -0.11 + i * 0.11, 0.12, 0.12, 0.095, 0.05, 0.15, 0.016);
    k.box('iron', -0.11 + i * 0.11, 0.148, 0.09, 0.09, 0.008, 0.05, 0.003);
  }
  k.box('paper', 0, 0.108, -0.08, 0.2, 0.004, 0.05, 0.001);
})).clone();
// A leather purse with its coins spilled out.
const purse = () => (purses ??= merged((k) => {
  k.ball('hide', 0, 0.045, 0, 0.09, 0.05, 0.075);
  k.turn('hide', [[0.03, 0], [0.02, 0.02], [0.034, 0.04], [0.03, 0.04], [0.014, 0.02], [0.02, 0]], 0, 0.085, 0, 28);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, r = 0.09 + 0.09 * ((i * 0.37) % 1);
    k.add('brass', coin, r * Math.cos(a), 0.004 + (i % 3) * 0.004, r * Math.sin(a), 0, 0.12 * Math.sin(i), 0.12 * Math.cos(i * 2));
  }
})).clone();
const coin = new T.CylinderGeometry(0.018, 0.018, 0.0036, 32);
function medkit() {
  const shell = [], trim = [], cross = [];
  // A box with chamfered vertical corners and lid edge.
  const slab = (list, w, h, d, x, y, z, r = 0.02) => {
    const shape = new T.Shape(), a = w / 2 - r, b = d / 2 - r;
    shape.absarc(a, b, r, 0, Math.PI / 2);
    shape.absarc(-a, b, r, Math.PI / 2, Math.PI);
    shape.absarc(-a, -b, r, Math.PI, Math.PI * 1.5);
    shape.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
    const bevel = Math.min(0.012, h * 0.3);
    const g = new T.ExtrudeGeometry(shape, { depth: h - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 5 });
    list.push(g.rotateX(-Math.PI / 2).translate(x, y + bevel, z));
  };
  slab(shell, 0.52, 0.13, 0.34, 0, 0.01, 0, 0.05);
  slab(shell, 0.52, 0.085, 0.34, 0, 0.15, 0, 0.05);
  for (const x of [-0.21, -0.14, 0.14, 0.21]) slab(shell, 0.022, 0.17, 0.375, x, 0.03, 0, 0.008);
  slab(trim, 0.535, 0.014, 0.355, 0, 0.138, 0, 0.05);
  for (const x of [-0.16, 0.16]) slab(trim, 0.05, 0.075, 0.03, x, 0.105, 0.19, 0.008);
  trim.push(new T.TorusGeometry(0.075, 0.012, 8, 18, Math.PI).rotateX(-1.25).translate(0, 0.125, 0.2).toNonIndexed());
  slab(cross, 0.2, 0.012, 0.066, 0, 0.233, 0, 0.008);
  slab(cross, 0.066, 0.013, 0.2, 0, 0.233, 0, 0.008);
  slab(cross, 0.1, 0.034, 0.012, 0, 0.06, 0.178, 0.004);
  return [
    [mergeGeometries(shell), new T.MeshPhysicalMaterial({ color: 0xa8231f, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 })],
    [mergeGeometries(trim), new T.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.4, metalness: 0.5 })],
    [mergeGeometries(cross), new T.MeshStandardMaterial({ color: 0xf6f4ee, emissive: 0xfff4e8, emissiveIntensity: 0.9, roughness: 0.5 })],
  ];
}
