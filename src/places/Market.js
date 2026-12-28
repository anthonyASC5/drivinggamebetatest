import * as T from 'three';
import { canvasMap } from '../world.js';
import { crate, ground, shelf, sign, tube } from './Kit.js';

// Aisle 6 Market. Walk in, fill the list, and get out before the intercom runs
// out of numbers. The doors stop being automatic the moment you lift anything.
const { clamp, smoothstep } = T.MathUtils, PI = Math.PI;
const W = 13, BACK = -11, FRONT = 9, TALL = 4.2, LIMIT = 100;
export function market(w) {
  const o = ground(w, 1460, 0, TALL), g = w.g;
  const plain = (color, roughness, surface) => Object.assign(new T.MeshStandardMaterial({ color, roughness }), { userData: { surface } });
  Object.assign(o.m, { wine: plain(0x4a0f0c, 0.18, 'glass'), ash: plain(0xb79a70, 0.6, 'wood') });
  o.floor('tile', -W, BACK, W, FRONT);
  o.roof('enamel', -W, BACK, W, FRONT);
  o.wall('cream', -W, BACK, -W, FRONT);
  o.wall('cream', W, BACK, W, FRONT);
  for (const [a, b] of [[-W, 8.6], [10.6, W]]) o.wall('cream', a, BACK, b, BACK);
  o.box('cream', 9.6, 3.35, BACK, 2, 1.7, 0.2, 0);
  // Shopfront glazing either side of the sliding doors, dark street behind.
  for (const [a, b] of [[-W, -1.6], [1.6, W]]) {
    o.wall('dark', a, FRONT, b, FRONT, { h: 0.6 });
    o.box('dark', (a + b) / 2, 3.7, FRONT, b - a, 1, 0.2, 0);
    o.box('screen', (a + b) / 2, 1.9, FRONT + 0.03, b - a, 2.7, 0.04, 0);
    for (let i = 0; i <= 5; i++) o.box('steel', a + ((b - a) * i) / 5, 1.9, FRONT - 0.03, 0.07, 2.7, 0.08, 0.01);
  }
  o.box('dark', 0, 3.6, FRONT, 3.3, 1.2, 0.2, 0);
  o.solid(-1.6, FRONT - 0.05, 1.6, FRONT + 0.2);
  o.box('screen', 0, 1.5, FRONT + 0.12, 3.2, 3, 0.04, 0);
  o.box('tread', 0, 0.006, FRONT - 0.9, 3, 0.014, 1.4, 0.004);
  // Ceiling: beams and rows of tubes, two of them failing.
  for (let i = 0; i < 6; i++) o.box('steel', 0, TALL - 0.12, -9 + i * 3.4, W * 2, 0.2, 0.12, 0.01);
  for (const x of [-9, -5.4, -1.8, 1.8, 5.4, 9]) for (const z of [-7.5, -2, 3.5]) tube(o, x, TALL - 0.3, z, 2.6, 'z');
  // --- Aisles: five double-sided runs of shelving, end caps and hanging numbers -------
  const colours = ['#b3262a', '#d8a11d', '#2e6d3c', '#2c5796', '#e6e0d2', '#7c3f1c', '#5b3a7a', '#d06a2a'];
  const labels = colours.map((c, i) => {
    const m = new T.MeshStandardMaterial({
      roughness: 0.55,
      map: canvasMap(128, 128, (q) => {
        q.fillStyle = c;
        q.fillRect(0, 0, 128, 128);
        q.fillStyle = i === 4 ? '#7a2020' : '#f2ecdc';
        q.fillRect(0, 26 + (i % 3) * 8, 128, 46);
        q.fillStyle = c;
        q.font = '700 24px Arial';
        q.textAlign = 'center';
        q.fillText(['BEANS', 'CORN', 'PEAS', 'TUNA', 'OATS', 'CHILI', 'JAM', 'SOUP'][i], 64, 58 + (i % 3) * 8);
        q.fillStyle = '#0003';
        for (let k = 0; k < 6; k++) q.fillRect(k * 22, 108, 12, 14);
      }),
    });
    m.userData.surface = 'painted';
    return m;
  });
  const can = new T.CylinderGeometry(0.042, 0.042, 0.115, 20), pack = new T.BoxGeometry(0.15, 0.24, 0.07), jar = new T.LatheGeometry([[0, 0], [0.045, 0], [0.047, 0.01], [0.047, 0.11], [0.036, 0.13], [0.038, 0.155], [0, 0.155]].map((p) => new T.Vector2(...p)), 18);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const aisles = [-7.5, -3.75, 0, 3.75, 7.5], from = -7.2, to = 2.6;
  for (const [n, x] of aisles.entries()) {
    const long = to - from, mid = (from + to) / 2;
    o.box('steel', x, 0.09, mid, 1.06, 0.18, long, 0.01);
    o.box('enamel', x, 1.1, mid, 0.05, 2, long, 0.004);
    for (let t = 0; t < 4; t++) {
      const y = 0.2 + t * 0.48;
      for (const s of [-1, 1]) {
        o.box('steel', x + s * 0.27, y, mid, 0.48, 0.03, long, 0.004);
        o.box('red', x + s * 0.515, y, mid, 0.012, 0.045, long, 0);
        // Stock thins out towards the front, where people grabbed and ran.
        for (let z = from + 0.12; z < to - 0.1; z += 0.19) {
          if (rnd() < 0.26 + 0.34 * smoothstep(z, -2, 2.6)) continue;
          const m = labels[(Math.floor((z - from) / 1.2) * 3 + t * 5 + n + (s > 0 ? 2 : 0)) % 8], kind = (t + n) % 3;
          if (kind === 0) for (const d of [0.02, 0.12]) o.add(m, can, x + s * (0.42 - d), y + 0.075, z, rnd() * 6.28);
          else if (kind === 1) o.add(m, pack, x + s * 0.38, y + 0.136, z, PI / 2 + (rnd() - 0.5) * 0.3);
          else o.add(m, jar, x + s * 0.4, y + 0.016, z, rnd() * 6.28);
        }
      }
    }
    for (const z of [from, to]) o.box('steel', x, 1.05, z, 1.04, 2.1, 0.05, 0.01);
    o.solid(x - 0.55, from - 0.05, x + 0.55, to + 0.05, 2.1);
    // The number of the aisle to its left hangs over the gap.
    if (n) {
      const at = x - 1.875, plate = ['Tins · Soup', 'Cereal · Bread', 'Cleaning · Bleach', 'Medicine · Batteries'][n - 1], number = n + 3;
      for (const s of [-1, 1]) {
        const board = sign([String(number), plate], { w: 1.5, h: 0.62, lit: number === 6 ? 1.5 : 0.7, back: number === 6 ? '#8c1712' : '#16324e', font: '300 74px Inter,Helvetica,Arial' });
        o.place(board, at, 3.05, -2.2 + s * 0.02, s > 0 ? 0 : PI);
      }
      for (const s of [-0.6, 0.6]) o.rod('steel', at + s, 3.68, -2.2, 0.006, 0.66);
    }
  }
  // Aisle 6: a spill, a mop bucket and a sign that came too late.
  const six = aisles[3] - 1.875;
  o.add('wine', new T.CircleGeometry(0.8, 48).rotateX(-PI / 2), six, 0.006, -1.4, 0, 0, 0, 1, 1, 1.5);
  o.add('wine', new T.CircleGeometry(0.3, 32).rotateX(-PI / 2), six + 0.5, 0.0065, -3, 0.4, 0, 0, 1.6, 1, 0.8);
  for (const s of [-1, 1]) o.box('hazard', six - 0.5, 0.3, 0.6 + s * 0.12, 0.3, 0.62, 0.02, 0.008, 0, s * 0.35);
  o.turn('hazard', [[0, 0], [0.17, 0], [0.21, 0.32], [0.19, 0.32], [0.155, 0.02], [0, 0.02]], six + 0.6, 0.06, 0.3, 36);
  o.rod('ash', six + 0.62, 0.8, 0.32, 0.013, 1.5);
  for (let i = 0; i < 26; i++) o.add(labels[i % 8], can, six + (rnd() - 0.5) * 2, 0.043, -2.6 + rnd() * 4, rnd() * 6, PI / 2);
  // --- Back wall: a run of fridges, still lit, and the way to the stockroom ------------
  for (let i = 0; i < 10; i++) {
    const x = -11.6 + i * 1.95;
    o.box('dark', x, 1.15, BACK + 0.45, 1.9, 2.3, 0.7, 0.012);
    o.box('cold', x, 2.1, BACK + 0.76, 1.6, 0.02, 0.02, 0);
    for (let t = 0; t < 4; t++) {
      o.box('steel', x, 0.32 + t * 0.44, BACK + 0.86, 1.74, 0.02, 0.24, 0);
      for (let k = 0; k < 9; k++) if (rnd() > 0.3) o.add(t % 2 ? 'glass' : labels[(k + i) % 8], jar, x - 0.74 + k * 0.185, 0.33 + t * 0.44, BACK + 0.86, 0, 0, 0, 1.15, 1.5, 1.15);
    }
    o.box('glass', x, 1.15, BACK + 1.02, 1.84, 2.1, 0.012, 0);
    o.rod('steel', x + 0.8, 1.15, BACK + 1.06, 0.012, 0.7);
  }
  o.solid(-12.7, BACK, 7.9, BACK + 1.08, 2.3);
  // Stockroom door: rubber strips over a black gap.
  o.box('screen', 9.6, 1.25, BACK - 0.02, 2, 2.5, 0.02, 0);
  for (let i = 0; i < 9; i++) o.box('rubber', 8.72 + i * 0.22, 1.25, BACK + 0.1, 0.19, 2.44, 0.012, 0, 0, 0, (i % 3 - 1) * 0.02);
  o.solid(8.6, BACK - 0.1, 10.6, BACK + 0.1);
  crate(o, 11.6, 0, -9.8, 0.8, 0.2);
  crate(o, 11.5, 0.8, -9.7, 0.6, 0.5);
  o.solid(11.1, -10.3, 12.1, -9.3, 1.4);
  // --- Produce tables on the left and pharmacy shelving on the right --------------------
  for (const z of [-5.5, -1.5]) {
    o.box('rot', -11.4, 0.42, z, 1.5, 0.84, 2.6, 0.02);
    for (let i = 0; i < 3; i++) {
      o.box('rot', -11.4, 0.9, z - 0.86 + i * 0.86, 1.4, 0.12, 0.8, 0.01);
      for (let k = 0; k < 20; k++) o.ball(['olive', 'hazard', 'wine'][i], -11.95 + (k % 5) * 0.27, 0.99 + (k > 14 ? 0.08 : 0), z - 1.12 + i * 0.86 + Math.floor((k % 15) / 5) * 0.24, 0.072, 0.066, 0.072);
    }
    o.solid(-12.2, z - 1.35, -10.6, z + 1.35, 1);
  }
  const place = shelf(o, 12.6, -4, PI / 2, 5, 4);
  for (let t = 0; t < 4; t++) for (let i = 0; i < 16; i++) if (rnd() > 0.35) o.box(i % 3 ? 'enamel' : 'teal', ...((p) => [p[0], p[1] + 0.07, p[2]])(place(t, -2.3 + i * 0.3)), 0.12, 0.13, 0.09, 0.004);
  o.solid(12.3, -6.5, 13, -1.5, 2);
  // --- Checkouts: belts, tills, dividers and a nest of trolleys -------------------------
  for (const [i, x] of [-7, -3.6, 4, 7.4].entries()) {
    o.box('enamel', x, 0.45, 5.6, 0.9, 0.9, 2.4, 0.02);
    o.box('rubber', x, 0.91, 5.2, 0.62, 0.03, 1.5, 0.01);
    o.box('dark', x + 0.1, 1.1, 6.4, 0.4, 0.34, 0.36, 0.02);
    o.box('green', x + 0.1, 1.2, 6.215, 0.26, 0.1, 0.01, 0);
    o.rod('steel', x - 0.36, 1.6, 6.6, 0.018, 1.5);
    o.place(sign(String(i + 1), { w: 0.34, h: 0.34, lit: i === 1 ? 2 : 0.3, back: '#16324e' }), x - 0.36, 2.4, 6.62, PI);
    o.place(sign(String(i + 1), { w: 0.34, h: 0.34, lit: i === 1 ? 2 : 0.3, back: '#16324e' }), x - 0.36, 2.4, 6.6, 0);
    o.solid(x - 0.46, 4.4, x + 0.46, 6.8, 1.1);
  }
  for (let i = 0; i < 5; i++) {
    const x = 11.2, z = 7.6 - i * 0.34;
    for (const y of [0.45, 0.62, 0.8, 0.98]) o.pipe('steel', [[x - 0.26, y, z - 0.44], [x + 0.26, y, z - 0.44], [x + 0.3, y, z + 0.42], [x - 0.3, y, z + 0.42], [x - 0.26, y, z - 0.44]], 0.005, 6, 30);
    for (let q = 0; q < 7; q++) for (const s of [-1, 1]) o.rod('steel', x + s * 0.28, 0.72, z - 0.4 + q * 0.13, 0.004, 0.56, 'y', 6);
    o.rod('red', x, 1.03, z + 0.48, 0.016, 0.6, 'x');
    for (const s of [-1, 1]) for (const q of [-0.34, 0.34]) o.ball('rubber', x + s * 0.22, 0.05, z + q, 0.03, 0.05, 0.05);
  }
  o.solid(10.8, 5.7, 11.6, 8.2, 1.1);

  // --- The way in: two glass leaves and the steel shutter that ends the visit -----------
  const leaves = [-1, 1].map((s) => o.piece((k) => {
    k.box('glass', 0, 1.4, 0, 1.5, 2.7, 0.02, 0);
    for (const e of [-1, 1]) k.box('steel', e * 0.74, 1.4, 0, 0.06, 2.8, 0.06, 0.01);
    for (const y of [0.04, 2.77, 1.05]) k.box('steel', 0, y, 0, 1.5, 0.07, 0.05, 0.01);
  }, s * 0.76, 0, FRONT - 0.2));
  const gate = o.piece((k) => {
    for (let i = 0; i < 15; i++) k.box('steel', 0, 0.1 + i * 0.2, 0, 3.3, 0.185, 0.03, 0.012);
  }, 0, 3, FRONT - 0.32);
  const horn = [-1, 1].map((s) => o.place(new T.Mesh(new T.SphereGeometry(0.09, 24, 16), new T.MeshBasicMaterial({ color: 0x300404 })), s * 6, 3.6, 7.6));
  // --- The list ---------------------------------------------------------------------
  const goods = [
    ['Bandages', 11.9, -2.4, (k) => { k.box('enamel', 0, 0.12, 0, 0.34, 0.24, 0.24, 0.02); k.box('red', 0, 0.12, 0.122, 0.16, 0.05, 0.006, 0); k.box('red', 0, 0.12, 0.122, 0.05, 0.16, 0.006, 0); }],
    ['Bottled water', -9.4, -4.4, (k) => { for (const [a, b] of [[-0.09, -0.09], [0.09, -0.09], [-0.09, 0.09], [0.09, 0.09]]) { k.turn('glass', [[0, 0], [0.075, 0], [0.078, 0.02], [0.07, 0.12], [0.078, 0.22], [0.03, 0.29], [0.03, 0.32], [0, 0.32]], a, 0, b, 28); k.turn('navy', [[0.032, 0.3], [0.034, 0.34], [0, 0.34]], a, 0, b, 20); } }],
    ['Batteries', 5.7, -5.2, (k) => { k.box('hazard', 0, 0.08, 0, 0.3, 0.16, 0.2, 0.012); for (let i = 0; i < 4; i++) k.rod('gold', -0.1 + i * 0.066, 0.18, 0, 0.022, 0.12); }],
    ['Canned food', -1.9, -4.9, (k) => { k.box('rot', 0, 0.06, 0, 0.42, 0.12, 0.3, 0.01); for (let i = 0; i < 6; i++) k.add(labels[i], can, -0.13 + (i % 3) * 0.13, 0.16, i < 3 ? -0.07 : 0.07); }],
    ['Bleach', six, -4.6, (k) => { for (const s of [-0.12, 0.12]) { k.box('enamel', s, 0.14, 0, 0.16, 0.28, 0.12, 0.03); k.rod('navy', s, 0.31, 0, 0.025, 0.06); k.box('navy', s, 0.14, 0.062, 0.11, 0.12, 0.004, 0); } }],
    ['Lamp oil', -5.6, 0.6, (k) => { k.box('red', 0, 0.17, 0, 0.3, 0.34, 0.18, 0.03); k.rod('dark', 0.08, 0.37, 0, 0.025, 0.07); k.pipe('red', [[-0.1, 0.33, 0], [-0.08, 0.41, 0], [0.0, 0.41, 0], [0.02, 0.34, 0]], 0.012, 10, 20); }],
  ].map(([name, x, z, build]) => {
    const item = o.piece(build, x, 0.02, z), ring = o.place(new T.Mesh(new T.RingGeometry(0.34, 0.36, 48).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: new T.Color(1.6, 1.6, 1.6), transparent: true, opacity: 0.8, depthWrite: false })), x, 0.02, z);
    return { name, item, ring, x, z, taken: false };
  });
  o.light(-7.5, 3.6, -4, 0xe6f0ff, 46, 10);
  o.light(0, 3.6, -4, 0xe6f0ff, 46, 10);
  o.light(7.5, 3.6, -4, 0xe6f0ff, 46, 10);
  const blink = o.light(-3, 3.6, 4.4, 0xe6f0ff, 40, 10);
  o.light(6, 3.6, 5, 0xe6f0ff, 38, 10);
  const alarm = o.light(0, 3.2, 7, 0xff2414, 34, 11);
  o.box('paper', 2.3, 1.45, FRONT - 0.16, 0.3, 0.42, 0.01, 0);
  o.box('hazard', 2.3, 1.45, FRONT - 0.15, 0.4, 0.52, 0.01, 0.004);
  o.finish();
  o.dim(alarm, 0);

  // 'shop' until something is lifted, 'locked' while it counts, then 'open'.
  let state = 'shop', left = LIMIT, wave = 0, shut = 0, slide = 0, called = 0, first = [];
  const add = (x, z, kind) => ({ kind, x: o.cx + x, z: o.cz + z, yaw: Math.random() * 6 });
  const fresh = () => (first = [add(-9.4, -8.6, 'slow'), add(-1.9, -8.8, 'woman'), add(5.6, 1.6, 'medium')]);
  fresh();
  const active = () => w.jobs?.active?.id === 'cleanup-on-aisle-6';
  const said = (text, voice = text) => {
    w.say('Intercom · ' + text);
    g.message = 3.2;
    w.sound.cue('chime');
    w.sound.speak?.(voice);
  };
  const got = () => goods.filter((q) => q.taken).length;
  function take(q) {
    q.taken = true;
    q.item.visible = q.ring.visible = false;
    w.act('take');
    w.sound.cue('cloth');
    w.say(`${q.name} · ${got()} of ${goods.length}`);
    if (state === 'shop') lock();
    if (got() === goods.length) {
      state = 'open';
      o.dim(alarm, 0.4);
      w.sound.cue('shutter');
      said('Thank you for shopping. Doors open.');
      w.jobs?.advance('collect');
    }
  }
  function lock() {
    state = 'locked';
    left = LIMIT;
    wave = 5;
    called = LIMIT;
    w.sound.cue('shutter');
    w.later(0.9, () => state === 'locked' && said('Cleanup on aisle six. This store will close in one hundred seconds.'));
  }
  // The list is pinned by the baskets, for anyone who said no the first time.
  const offer = () => w.jobs.propose('cleanup-on-aisle-6', () => w.say('Collect six supplies · They’re ringed on the floor'));
  o.spot('list', 2.3, 8, 1, 'Read the shopping list', offer, () => !w.jobs.active && w.jobs.status['cleanup-on-aisle-6'] === 'available');
  for (const q of goods) o.spot('get ' + q.name, q.x, q.z, 1.5, 'Take ' + q.name.toLowerCase(), () => take(q), () => !q.taken && active());
  return {
    ...o,
    entry: { x: 0, z: 7.4, yaw: 0 },
    exit: { x: 0, z: 8, reach: 1.25 },
    exitTitle: 'Leave the supermarket',
    tone: [0xdfe9f2, 0x6b675e, 0.44],
    torch: 9,
    step: 'tap_',
    hi: TALL,
    goods,
    get residents() {
      return first;
    },
    get locked() {
      return state === 'locked' ? 'Locked · Finish the list' : null;
    },
    get left() {
      return state === 'locked' ? left : null;
    },
    get state() {
      return state;
    },
    count: got,
    // Skip ahead, for testing the last seconds.
    set left(v) {
      left = v;
    },
    update(dt, t) {
      const want = state === 'locked' ? 1 : 0;
      shut += clamp(want - shut, -dt * 0.9, dt * 1.6);
      gate.position.y = 3 * (1 - shut);
      const near = state !== 'locked' && Math.hypot(w.p.x - o.cx, w.p.z - o.cz - 8.4) < 2.6;
      slide += ((near ? 1 : 0) - slide) * Math.min(1, dt * 5);
      leaves.forEach((l, i) => (l.position.x = (i ? 1 : -1) * (0.76 + slide * 1.4)));
      for (const q of goods) {
        q.ring.visible = !q.taken && active();
        q.ring.material.opacity = 0.45 + 0.35 * Math.sin(t * 3);
      }
      if (o.root.visible) o.dim(blink, Math.sin(t * 13) * Math.sin(t * 3.1) > 0.72 ? 0.15 : 1);
      if (state !== 'locked') return;
      left -= dt;
      const pulse = 0.35 + 0.65 * Math.max(0, Math.sin(t * 5));
      o.dim(alarm, pulse);
      for (const h of horn) h.material.color.setRGB(3.4 * pulse, 0.12, 0.06);
      // The voice counts at the marks people remember, then every second.
      for (const mark of [60, 30, 20, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]) if (called > mark && left <= mark) {
        called = mark;
        if (mark > 10) said(mark + ' seconds.');
        else {
          w.sound.cue('tick');
          w.sound.speak?.(String(mark));
        }
      }
      if ((wave -= dt) <= 0) {
        wave = Math.max(7, 14 - (LIMIT - left) / 14);
        const kinds = ['medium', 'fast', 'slow', 'woman', 'police'];
        const n = left < 45 ? 3 : 2;
        w.horde.lodge(w.p, Array.from({ length: n }, (_, i) => add(9.1 + (i % 2), -10.2 + i * 0.7, kinds[Math.floor(Math.random() * kinds.length)])), { follows: true });
        w.sound('snarl', o.at(9.6, -10, 1));
      }
      if (left <= 0) {
        // Too slow: the shutters give, and so does the stockroom door.
        state = 'open';
        o.dim(alarm, 0);
        said('This store is now closed.');
        w.horde.lodge(w.p, Array.from({ length: 5 }, (_, i) => add(8.9 + (i % 3) * 0.7, -10.2 + Math.floor(i / 3) * 0.8, i % 2 ? 'fast' : 'medium')), { follows: true });
        w.jobs?.fail('time');
      }
    },
    // Put the goods back on the shelves for another attempt.
    restock() {
      state = 'shop';
      left = LIMIT;
      for (const q of goods) {
        q.taken = false;
        q.item.visible = true;
      }
      o.dim(alarm, 0);
      for (const h of horn) h.material.color.setHex(0x300404);
    },
    arrive() {
      if (state !== 'shop' && !active()) this.restock();
      w.later(0.7, offer);
    },
    leave() {
      o.dim(alarm, 0);
      if (active()) got() === goods.length ? w.jobs.advance('leave') : w.jobs.abandon();
    },
    reset() {
      this.restock();
      fresh();
    },
  };
}
