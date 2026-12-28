import { breathe } from './Pace.js';
import * as T from 'three';
import { ROOM, armchair, art, batch, lamp, once, picture } from './Suite.js';
import { prop } from './Props.js';
import { canvasMap } from '../world.js';

// What stands in a guest room. Every room shares one shell; its bed, seat, desk
// and the rest are dealt from these sets, so that no two on a storey match. All
// versions of a piece keep to the footprint listed in `roomSolids`.
const PI = Math.PI, { w: W, h: H } = ROOM;
const bx = W - 0.16, bz = 3.95, STANDS = [2.62, 5.28];

// --- Beds --------------------------------------------------------------------------------
const pillow = () => once('pillow', () => {
  const g = new T.SphereGeometry(1, 48, 32), { position } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i), sq = (v) => Math.sign(v) * Math.abs(v) ** 0.55;
    position.setXYZ(i, sq(x) * 0.23, y * 0.095 * (1 - 0.5 * Math.max(Math.abs(x), Math.abs(z)) ** 6) + 0.006 * Math.sin(x * 9 + z * 7), sq(z) * 0.36);
  }
  g.computeVertexNormals();
  return g;
});
const pillows = (k, list) => list.forEach(([x, y, z, ry = 0, rz = 0]) => k.add('sheet', pillow(), x, y, z, ry, 0, rz));
function divan(k) {
  k.box('hide', W - 0.09, 0.86, bz, 0.12, 1.26, 2.12, 0.05);
  k.box('walnut', W - 0.05, 0.86, bz, 0.06, 1.36, 2.24, 0.02);
  k.box('walnut', bx - 1.04, 0.2, bz, 2.08, 0.2, 1.92, 0.02);
  for (const [x, z] of [[-2.0, -0.88], [-2.0, 0.88], [-0.1, -0.88], [-0.1, 0.88]]) k.box('walnut', bx + x, 0.06, bz + z, 0.08, 0.12, 0.08, 0.01);
  k.box('sheet', bx - 1.03, 0.41, bz, 2.03, 0.26, 1.86, 0.075);
}
// A sheet of cloth shaped by `drape`, seen from both sides.
function cloth(k, mat, w, d, drape, x, z, y = 0) {
  const g = new T.PlaneGeometry(w, d, 60, 80), { position } = g.attributes;
  for (let i = 0; i < position.count; i++) position.setXYZ(i, ...drape(position.getX(i), position.getY(i)));
  g.computeVertexNormals();
  k.add(mat, g, x, y, z);
  const under = g.clone();
  under.index.array.reverse();
  under.computeVertexNormals();
  k.add(mat, under, x, y - 0.006, z);
}
const crease = (x, z) => 0.014 * Math.sin(x * 9 + z * 6) + 0.018 * Math.sin(z * 11 - x * 4) * Math.sin(x * 5 + 1) + 0.012 * Math.sin(x * 23 + z * 17);
// Duvet thrown half back, with folds and a hem that hangs over the side.
const thrown = (mat) => (k) => {
  divan(k);
  cloth(k, mat, 1.5, 2.3, (x, z) => {
    const over = Math.max(0, Math.abs(z) - 0.92), back = Math.max(0, x - 0.52 - 0.2 * Math.sin(z * 1.4 + 0.6));
    return [x - back * 1.45, 0.612 + crease(x, z) + Math.sin(Math.min(1, back * 5) * PI * 0.5) * 0.09 + (back > 0 ? 0.03 * Math.sin(z * 9) : 0) - over * 1.05, Math.sign(z) * Math.min(Math.abs(z), 0.94 + over * 0.12 + 0.012 * Math.sin(x * 16))];
  }, bx - 1.36, bz);
  pillows(k, [[bx - 0.3, 0.62, bz - 0.46, 0.06, 0.1], [bx - 0.3, 0.62, bz + 0.46, -0.1, 0.1], [bx - 0.18, 0.76, bz - 0.44, -0.05, 0.75]]);
};
// Turned down and smoothed, as housekeeping left it.
const made = (mat) => (k, put) => {
  divan(k);
  const flat = (y) => (x, z) => {
    const over = Math.max(0, Math.abs(z) - 0.93), foot = Math.max(0, -x - 0.72);
    return [x + foot * 0.85, y + crease(x, z) * 0.12 - over * 1.02 - foot * 0.9, Math.sign(z) * Math.min(Math.abs(z), 0.945 + over * 0.06)];
  };
  cloth(k, mat, 1.62, 2.4, flat(0.565), bx - 1.3, bz);
  cloth(k, 'sheet', 0.24, 2.36, (x, z) => { const [, y, w] = flat(0.578)(0, z); return [x, y, w * 1.005]; }, bx - 0.62, bz);
  pillows(k, [[bx - 0.26, 0.61, bz - 0.46, 0, 0.12], [bx - 0.26, 0.61, bz + 0.46, 0, 0.12], [bx - 0.15, 0.76, bz - 0.45, 0, 0.7], [bx - 0.15, 0.76, bz + 0.45, 0, 0.7]]);
  put('cushions', bx - 0.52, 0.57, bz, -PI / 2, 0.8);
};
// Left in a hurry: bare mattress, bedding dragged to the floor.
function stripped(k) {
  divan(k);
  cloth(k, 'linen', 1.7, 2.1, (x, z) => {
    // Hangs from the foot of the bed and pools on the carpet.
    const fall = Math.max(0, -x + 0.35), drop = Math.min(0.53, fall * 1.1), out = Math.max(0, fall - 0.48);
    return [Math.min(x, 0.85) - 0 + (fall ? fall * 0.72 - out * 0.35 : 0), 0.565 - drop + Math.abs(crease(x, z * 1.4)) * (1 + out * 3) + 0.012, z * (0.62 + 0.14 * out) + 0.09 * Math.sin(x * 6)];
  }, bx - 1.9, bz + 0.2);
  pillows(k, [[bx - 0.4, 0.62, bz + 0.5, 0.5, 0.1], [4.55, 0.1, 5.4, 1.1, 0.05]]);
}
function carved(k, put) {
  put('gothicBed', W - 1.08, 0, bz, -PI / 2, [1.24, 0.94, 1.02]);
  pillows(k, [[W - 0.42, 0.68, bz - 0.4, 0, 0.2], [W - 0.42, 0.68, bz + 0.4, 0.05, 0.2]]);
}
function twins(k, put) {
  for (const s of [-1, 1]) {
    const z = bz + s * 0.51;
    put('ironBed', W - 1.05, 0, z, -PI / 2);
    k.box('linen', W - 1.05, 0.52, z, 1.88, 0.15, 0.84, 0.06);
    pillows(k, [[W - 0.36, 0.64, z, 0.1 * s, 0.1]]);
    if (s < 0) k.box('teal', W - 1.42, 0.55, z, 1.1, 0.12, 0.88, 0.05);
    else cloth(k, 'velvet', 1.0, 1.0, (x, q) => [x, 0.63 + 2.4 * Math.abs(crease(x * 1.6, q * 1.6)) - Math.max(0, q - 0.4) * 1.6, Math.min(q, 0.43)], W - 1.45, z);
  }
}

// --- The rest ------------------------------------------------------------------------------
function trinkets(k, y, put, clock) {
  const x = W - 0.42;
  if (clock) put('alarmClock', x, y, STANDS[0] + 0.1, -PI / 2 - 0.3);
  else {
    k.box('red', x, y + 0.013, STANDS[0] + 0.12, 0.13, 0.026, 0.19, 0.004, 0.4);
    k.box('paper', x + 0.005, y + 0.013, STANDS[0] + 0.122, 0.125, 0.019, 0.182, 0.002, 0.4);
  }
  k.box('black', x, y + 0.028, STANDS[1] - 0.12, 0.16, 0.05, 0.13, 0.018, 0.3);
  k.box('black', x, y + 0.068, STANDS[1] - 0.12, 0.05, 0.035, 0.2, 0.016, 0.3);
}
const stand = (name, y, scale = 1, clock = true) => (k, put) => {
  for (const z of STANDS) {
    put(name, W - 0.29, 0, z, -PI / 2, scale);
    lamp(k, W - 0.2, y, z, 0.5);
  }
  if (name !== 'tallTable') trinkets(k, y, put, clock);
};
function nightStands(k, put) {
  for (const z of STANDS) {
    const x = W - 0.3;
    k.box('walnut', x, 0.31, z, 0.46, 0.44, 0.48, 0.014);
    k.box('walnut', x, 0.555, z, 0.52, 0.035, 0.54, 0.012);
    for (const y of [0.22, 0.42]) {
      k.box('walnut', x - 0.235, y, z, 0.02, 0.16, 0.42, 0.008);
      k.ball('brass', x - 0.255, y, z, 0.013, 0.013, 0.013);
    }
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) k.box('walnut', x + a * 0.19, 0.045, z + b * 0.2, 0.035, 0.09, 0.035, 0.008);
    lamp(k, x + 0.08, 0.57, z, 0.56);
  }
  trinkets(k, 0.572, put, false);
}
// Writing desk with a flat television above it.
function bureau(k) {
  k.box('walnut', 0.36, 0.74, 4.1, 0.6, 0.04, 1.6, 0.014);
  k.box('walnut', 0.34, 0.37, 3.5, 0.52, 0.7, 0.4, 0.012);
  k.box('black', 0.61, 0.37, 3.5, 0.02, 0.62, 0.34, 0.006);
  for (const y of [0.24, 0.5]) k.box('walnut', 0.34, y, 4.7, 0.5, 0.22, 0.38, 0.012);
  for (const y of [0.24, 0.5]) k.rod('brass', 0.6, y, 4.7, 0.007, 0.14, 'z');
  k.box('black', 0.085, 1.36, 3.95, 0.05, 0.68, 1.16, 0.014);
  k.box('screen', 0.113, 1.365, 3.95, 0.006, 0.62, 1.1, 0.002);
  lamp(k, 0.24, 0.76, 4.72, 0.46);
  k.box('paper', 0.42, 0.765, 4.05, 0.22, 0.006, 0.3, 0, 0.15);
  k.rod('brass', 0.46, 0.772, 4.12, 0.004, 0.14, 'z');
  k.turn('glass', [[0.03, 0], [0.034, 0.1], [0.032, 0.1], [0.028, 0.006], [0, 0.006]], 0.42, 0.762, 3.62, 28);
}
// Sets: [piece, scale, screen centre x, y, width, height] in the piece's own space.
const SETS = { dialSet: [-0.067, 0.262, 0.355, 0.272], cubeSet: [0.001, 0.257, 0.3, 0.226] };
const sideboard = (name, scale, top, set, ...extra) => (k, put) => {
  put(name, 0.36, 0, 4.1, PI / 2, scale);
  put(set, 0.36, top, 4.42, PI / 2 + 0.06);
  for (const [n, z, s = 1, turn = 0] of extra) put(n, 0.3, top, z, PI / 2 + turn, s);
};
const seat = (name, scale = 1) => (k, put) => put(name, 0.72, 0, 5.5, 2.1, scale);
function deskChair(k) {
  k.box('hide', 1.0, 0.46, 4.15, 0.46, 0.09, 0.46, 0.035, 0.35);
  k.box('hide', 1.19, 0.8, 4.08, 0.06, 0.46, 0.42, 0.028, 0.35, 0, -0.1);
  for (const [a, b] of [[-0.19, -0.19], [-0.19, 0.19], [0.19, -0.19], [0.19, 0.19]]) k.box('walnut', 1.0 + a * 0.94 + b * 0.34, 0.21, 4.15 - a * 0.34 + b * 0.94, 0.035, 0.42, 0.035, 0.008, 0.35);
}
function bench(k) {
  k.box('hide', 3.05, 0.42, 3.3, 0.42, 0.08, 0.8, 0.03);
  for (const [a, b] of [[-0.17, -0.34], [0.17, -0.34], [-0.17, 0.34], [0.17, 0.34]]) k.rod('brass', 3.05 + a, 0.19, 3.3 + b, 0.012, 0.38);
}
function holdall(k) {
  bench(k);
  k.box('black', 3.05, 0.58, 3.3, 0.36, 0.23, 0.62, 0.045);
  for (const s of [-1, 1]) k.box('hide', 3.05, 0.58, 3.3 + s * 0.2, 0.368, 0.238, 0.035, 0.012);
  k.pipe('hide', [[3.24, 0.62, 3.2], [3.29, 0.63, 3.24], [3.29, 0.63, 3.36], [3.24, 0.62, 3.4]], 0.01, 10, 24);
}
const hung = (seed) => (k) => picture(k, W - 0.045, 1.95, bz, -PI / 2, 1.05, 0.7, art(seed));
const shade = [[0, -0.24], [0.1, -0.22], [0.17, -0.15], [0.18, -0.07], [0, -0.05]];

const sets = {
  bed: { thrown: thrown('velvet'), tealThrown: thrown('teal'), made: made('teal'), whiteMade: made('linen'), stripped, carved, twins },
  stand: { walnut: nightStands, carved: stand('carvedStand', 0.7), painted: stand('paintedStand', 0.62, 1, false), pine: stand('pineStand', 0.55), tall: stand('tallTable', 0.76, [1.4, 1, 1.4]) },
  desk: {
    bureau, console: sideboard('console', 1, 0.94, 'dialSet', ['vase', 3.52]), chest: sideboard('gothicCommode', [1, 0.78, 1], 0.94, 'cubeSet', ['succulent', 3.62]),
    long: sideboard('longCommode', [0.355, 0.4, 0.46], 0.8, 'dialSet', ['boombox', 3.68, 0.62, -0.15]),
  },
  seat: { teal: (k) => armchair(k, 0.72, 5.5, 2.0, 'teal'), arm: seat('armChair'), green: seat('greenChair', 1.05), rocking: seat('rockingChair'), lounge: seat('loungeChair', 0.82), modern: seat('modernChair', 0.88), yoke: seat('yokeChair', 0.74) },
  stool: { hide: deskChair, ottoman: (k, put) => put('ottoman', 1.02, 0, 4.15, PI / 2, [0.62, 0.72, 0.66]), green: (k, put) => put('greenChair', 1.04, 0, 4.15, -PI / 2 + 0.3, 0.82) },
  bags: {
    holdall, travelled(k, put) { bench(k); put('travelledCase', 3.05, 0.46, 3.3, PI / 2 - 0.08); },
    pair(k, put) { bench(k); put('plainCase', 2.98, 0.46, 3.3, PI / 2 + 0.05, 0.94); put('travelledCase', 3.06, 0, 3.32, PI / 2, 0.62); },
    towels(k) { bench(k); for (let i = 0; i < 4; i++) k.box('sheet', 3.05, 0.49 + i * 0.05, 3.3, 0.34 - i * 0.01, 0.05, 0.5 - i * 0.02, 0.022, i * 0.03); },
  },
  wall: { a: hung(1), b: hung(3), c: hung(5), d: hung(8), mirror: (k, put) => put('archMirror', W - 0.05, 1.56, bz, -PI / 2, 1.25) },
  fitting: { lit: (k) => k.turn('shade', shade, 3.3, H, 3.6, 40), dark: (k) => k.turn('linen', shade, 3.3, H, 3.6, 40) },
};
// The rooms with a part in the story never change.
export const plain = { bed: 'thrown', stand: 'walnut', desk: 'bureau', seat: 'teal', stool: 'hide', bags: 'holdall', wall: 'a', fitting: 'lit', tv: null, bath: false };

// --- Television ----------------------------------------------------------------------------
let channels;
function broadcast() {
  if (channels) return channels;
  const material = (draw) => new T.MeshBasicMaterial({ map: canvasMap(512, 288, draw), color: 0xffffff });
  const snow = material((c) => {
    const d = c.createImageData(512, 288);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = 255 * Math.random() ** 1.6;
      d.data.set([v * 0.86, v * 0.94, v, 255], i);
    }
    c.putImageData(d, 0, 0);
  });
  const { map } = snow;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  const bulletin = material((c) => {
    const bars = ['#b8b8b0', '#b0ac22', '#22a8a8', '#24a030', '#a428a0', '#a82420', '#2426a4'];
    bars.forEach((b, i) => { c.fillStyle = b; c.fillRect((i * 512) / 7, 0, 512 / 7 + 1, 288); });
    c.fillStyle = '#08090c';
    c.fillRect(40, 66, 432, 156);
    c.fillStyle = '#f2f2ee';
    c.textAlign = 'center';
    c.font = '600 35px Helvetica, Arial';
    c.fillText('EMERGENCY BROADCAST', 256, 116);
    c.font = '300 24px Helvetica, Arial';
    c.fillText('STAY INSIDE · KEEP DOORS SHUT', 256, 156);
    c.fillText('AWAIT FURTHER INSTRUCTIONS', 256, 192);
  });
  return (channels = { snow, bulletin });
}
// A screen that follows the bulge of the tube it covers.
function tube(group, name, body) {
  const [cx, cy, w, h] = SETS[name], g = new T.PlaneGeometry(w, h, 12, 10), { position } = g.attributes, ray = new T.Raycaster(), at = new T.Vector3(), dir = new T.Vector3(0, 0, -1).transformDirection(body.matrixWorld);
  ray.layers.enableAll();
  for (let i = 0; i < position.count; i++) {
    const x = cx + position.getX(i), y = cy + position.getY(i);
    ray.set(at.set(x, y, 1).applyMatrix4(body.matrixWorld), dir);
    const hit = ray.intersectObject(body, true)[0];
    position.setXYZ(i, x, y, hit ? 1.004 - hit.distance : 0.2);
  }
  g.computeVertexNormals();
  return g.applyMatrix4(body.matrixWorld);
}

// --- Dealing -------------------------------------------------------------------------------
export async function roomSets() {
  const store = [];
  for (const side of [0, 1]) {
    const flip = !!side, all = {};
    for (const [slot, versions] of Object.entries(sets)) {
      all[slot] = {};
      for (const [name, build] of Object.entries(versions)) {
        await breathe();
        const k = batch(3), group = new T.Group(), placed = [];
        build(k, (piece, x, y, z, ry = 0, scale = 1) => {
          const o = prop(piece);
          o.position.set(flip ? W - x : x, y, z);
          o.rotation.y = flip ? -ry : ry;
          Array.isArray(scale) ? o.scale.set(...scale) : o.scale.setScalar(scale);
          group.add(o);
          placed.push([piece, o]);
        });
        for (const part of [...k.end({ flip: flip ? W : 0 }).children]) group.add(part);
        group.updateMatrixWorld(true);
        if (slot === 'desk') {
          const set = placed.find(([piece]) => SETS[piece]);
          const g = set ? tube(group, ...set) : new T.PlaneGeometry(1.08, 0.6).rotateY(flip ? -PI / 2 : PI / 2).translate(flip ? W - 0.118 : 0.118, 1.365, 3.95);
          const live = new T.Mesh(g, broadcast().snow);
          live.name = 'live';
          live.layers.set(1);
          group.add(live);
        }
        all[slot][name] = group;
      }
    }
    store.push(all);
  }
  // One of everything, kept out of sight, so that it is all prepared before play.
  const showroom = new T.Group();
  for (const versions of Object.values(store[0])) for (const o of Object.values(versions)) showroom.add(o.clone());
  const spare = new T.Mesh(new T.PlaneGeometry(0.5, 0.5), broadcast().bulletin);
  spare.layers.set(1);
  spare.position.set(3, 1.5, 3);
  showroom.add(spare);
  showroom.visible = false;
  const ray = new T.Raycaster(), down = new T.Vector3(0, -1, 0), from = new T.Vector3(), heights = new Map();
  ray.layers.enableAll();
  // Which set each loose item in `stashes` would rest on.
  const holds = { 0: 'stand', 1: 'desk', 3: 'bed', 5: 'seat' };
  return {
    showroom,
    // Eight different rooms: every set is shuffled and dealt round the storey.
    deal(count) {
      const looks = Array.from({ length: count }, () => ({}));
      const shuffled = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
      for (const slot in sets) {
        if (slot === 'fitting') continue;
        const deck = shuffled(Object.keys(sets[slot]));
        looks.forEach((look, i) => (look[slot] = deck[i % deck.length]));
      }
      const order = shuffled(looks);
      order.forEach((look, i) => {
        look.tv = i < 3 ? (i % 2 ? 'bulletin' : 'snow') : null;
        look.fitting = look.tv ? 'dark' : 'lit';
      });
      shuffled(looks).forEach((look, i) => (look.bath = i < 3));
      return looks;
    },
    // Swap a bay's furniture for the given look.
    furnish(bay, look) {
      bay.slots ??= {};
      for (const slot in sets) {
        const slotted = (bay.slots[slot] ??= { made: {} }), name = look[slot];
        slotted.now?.removeFromParent();
        slotted.now = slotted.made[name] ??= store[+bay.flip][slot][name].clone();
        bay.group.add(slotted.now);
      }
      const live = bay.slots.desk.now.getObjectByName('live');
      live.visible = !!look.tv;
      if (look.tv) live.material = broadcast()[look.tv];
      bay.look = look;
    },
    // The height of the surface under a stash, which depends on what is there.
    rest(bay, look, index, [x, y, z]) {
      const slot = holds[index];
      if (!slot) return y;
      const key = [+bay.flip, slot, look[slot]].join();
      if (!heights.has(key)) {
        ray.set(from.set(bay.flip ? W - x : x, 1.3, z), down);
        const hit = ray.intersectObject(store[+bay.flip][slot][look[slot]], true)[0];
        heights.set(key, hit ? hit.point.y + 0.012 : y);
      }
      return heights.get(key);
    },
    // Rolling static and a picture that will not quite hold. Returns the glow it throws.
    flicker(t, channel) {
      const { snow, bulletin } = broadcast();
      snow.map.offset.set(Math.random(), Math.random());
      const beat = 0.8 + 0.2 * Math.sin(t * 9.1) * Math.sin(t * 23.7);
      snow.color.setScalar(1.25 * beat);
      const slip = Math.sin(t * 0.9) > 0.97;
      bulletin.color.setScalar(slip ? 0.35 : 0.9 + 0.08 * beat);
      return channel === 'snow' ? beat * (0.86 + Math.random() * 0.14) : slip ? 0.5 : 0.92 + 0.08 * beat;
    },
  };
}
