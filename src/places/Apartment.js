import * as T from 'three';
import { lamp } from '../systems/Suite.js';
import { ground, sign } from './Kit.js';

// Apartment 665. Nothing in it moves while you can see it.
const PI = Math.PI;
export function apartment(w) {
  const o = ground(w, 840, 0, 2.7);
  o.floor('planks', -4.5, -7, 4.5, 3);
  o.roof('grime', -4.5, -7, 4.5, 3);
  o.wall('damask', -4.5, -7, -4.5, 3);
  o.wall('damask', 4.5, -7, 4.5, 3);
  o.wall('damask', -4.5, 3, 4.5, 3);
  o.wall('damask', -4.5, -7, 4.5, -7);
  // Bedroom behind a wall with a doorway; kitchen on the right.
  o.wall('grime', -4.5, -2.6, -2.2, -2.6, { thick: 0.12 });
  o.wall('grime', -1.2, -2.6, 0.4, -2.6, { thick: 0.12 });
  o.wall('grime', -2.2, -2.6, -1.2, -2.6, { thick: 0.12, h: 0.6, y: 2.1, solid: false });
  o.wall('grime', 0.4, -7, 0.4, -4.2, { thick: 0.12 });
  for (const [a, b, c, d] of [[-4.4, 2.9, 4.4, 2.9], [-4.4, -6.9, 4.4, -6.9]]) o.box('walnut', (a + c) / 2, 0.08, b, c - a, 0.16, 0.03, 0.005), void d;
  for (const x of [-4.4, 4.4]) o.box('walnut', x, 0.08, -2, 0.03, 0.16, 9.9, 0.005);
  // Front door with its number the wrong way round from inside.
  o.box('rot', 0, 1.05, 2.92, 0.96, 2.1, 0.07, 0.012);
  for (const y of [0.55, 1.5]) o.box('rot', 0, y, 2.875, 0.66, 0.72, 0.03, 0.02);
  for (const s of [-1, 1]) o.box('walnut', s * 0.55, 1.08, 2.9, 0.12, 2.16, 0.12, 0.012);
  o.box('walnut', 0, 2.17, 2.9, 1.24, 0.12, 0.12, 0.012);
  o.ball('brass', 0.38, 1.0, 2.83, 0.03, 0.03, 0.03);
  o.place(sign('665', { w: 0.3, h: 0.12, ink: '#b89a5a', font: '500 120px Georgia' }), 0, 1.78, 2.85, PI);
  // Kitchen: counters, a dripping sink, a fridge left ajar.
  o.box('rot', 4.1, 0.44, -5.2, 0.62, 0.88, 3.2, 0.012);
  o.box('marble', 4.08, 0.9, -5.2, 0.7, 0.045, 3.26, 0.012);
  for (let i = 0; i < 4; i++) {
    o.box('grime', 3.775, 0.46, -6.4 + i * 0.8, 0.02, 0.66, 0.7, 0.008);
    o.ball('brass', 3.75, 0.62, -6.13 + i * 0.8, 0.014, 0.014, 0.014);
    o.box('rot', 4.24, 1.75, -6.4 + i * 0.8, 0.36, 0.72, 0.74, 0.01);
  }
  o.box('chrome', 4.08, 0.915, -4.9, 0.42, 0.03, 0.6, 0.01);
  o.pipe('chrome', [[4.28, 0.92, -4.9], [4.28, 1.16, -4.9], [4.2, 1.24, -4.9], [4.1, 1.16, -4.9]], 0.012, 12, 30);
  o.box('enamel', 1.0, 0.92, -6.6, 0.72, 1.84, 0.62, 0.05);
  o.box('enamel', 0.62, 0.92, -6.02, 0.06, 1.8, 0.66, 0.025, 0.3);
  o.solid(3.75, -6.9, 4.45, -3.5, 1);
  o.solid(0.6, -6.95, 1.4, -6.2, 1.9);
  // Bed frame and boarded windows.
  o.box('rot', -3.2, 0.22, -5.9, 1.5, 0.26, 2, 0.02);
  o.box('linen', -3.2, 0.43, -5.9, 1.42, 0.2, 1.9, 0.07);
  o.box('rot', -3.2, 0.7, -6.86, 1.56, 1.1, 0.07, 0.02);
  o.solid(-3.95, -6.95, -2.45, -4.9, 0.6);
  for (const [x, z, ry] of [[-4.38, 0.4, PI / 2], [2.4, -6.88, 0]]) {
    const c = Math.cos(ry), s = Math.sin(ry);
    o.box('screen', x, 1.5, z, 1.2, 1.3, 0.02, 0, ry);
    for (let i = 0; i < 5; i++) o.box('rot', x + 0.03 * s, 0.98 + i * 0.26, z + 0.03 * c, 1.5, 0.17, 0.03, 0.006, ry, 0, 0.06 * Math.sin(i * 5));
  }
  // Tally marks where someone counted the visits.
  o.place(sign(['IT ONLY MOVES', 'WHEN YOU LOOK AWAY'], { w: 1.9, h: 0.6, ink: '#3a0d0a', font: '500 66px "Bradley Hand",Georgia' }), -3.1, 1.6, -2.52, 0);
  for (let i = 0; i < 42; i++) o.box('paper', -4.36, 1.95 - Math.floor(i / 14) * 0.2, -1.9 + (i % 14) * 0.07, 0.006, 0.13, 0.008, 0, 0, 0.05 * Math.sin(i * 7));

  // --- Things that move ---------------------------------------------------------------
  const movers = [], limb = (k, m, a, b, r) => k.pipe(m, [a, a.map((v, i) => (v + b[i]) / 2), b], r, 14, 10);
  const mover = (build, poses, r = 0.3) => {
    const root = o.piece(build);
    const solid = o.solid(-r, -r, r, r, 1);
    const item = { root, poses, at: 0, solid, r, unseen: 0, placed: [0, 0] };
    movers.push(item);
    pose(item, 0);
    return item;
  };
  function pose(item, n) {
    item.at = n;
    const [x, z, ry, y = 0, rx = 0] = item.poses[n];
    item.root.position.set(x, y, z);
    item.root.rotation.set(rx, ry, 0, 'YXZ');
    w.nav.translate(item.solid, x - item.placed[0], z - item.placed[1]);
    item.solid.disabled = y > 1 || rx !== 0;
    item.placed = [x, z];
  }
  const chair = (k) => {
    k.box('rot', 0, 0.45, 0, 0.42, 0.035, 0.42, 0.012);
    for (const a of [-0.18, 0.18]) for (const b of [-0.18, 0.18]) k.box('rot', a, 0.22, b, 0.035, 0.44, 0.035, 0.008);
    for (const a of [-0.18, 0.18]) k.box('rot', a, 0.72, 0.19, 0.035, 0.54, 0.035, 0.008, 0, 0.09);
    for (const y of [0.62, 0.76, 0.9]) k.box('rot', 0, y, 0.2, 0.36, 0.07, 0.02, 0.007, 0, 0.09);
  };
  // Chairs begin round the table and end round you.
  const T0 = [1.9, -0.6];
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2 + 0.3;
    mover(chair, [
      [T0[0] + Math.sin(a) * 0.95, T0[1] + Math.cos(a) * 0.95, a],
      [T0[0] + Math.sin(a) * 1.15, T0[1] + Math.cos(a) * 1.1, a + PI],
      [-1.6 + i * 0.95, 1.6 + (i % 2) * 0.3, i * 0.2],
      [-1.75 + (i % 2) * 0.1, -3.2 - i * 0.02, PI / 2, i * 0.52, 0],
      [-0.6 + i * 0.42, 2.35, 0, i % 2 ? 0.02 : 0.5],
    ], 0.22);
  }
  mover((k) => {
    k.turn('rot', [[0, 0.72], [0.58, 0.72], [0.6, 0.745], [0.58, 0.77], [0, 0.77]], 0, 0, 0, 64);
    k.turn('rot', [[0, 0], [0.3, 0], [0.28, 0.05], [0.06, 0.12], [0.05, 0.4], [0.09, 0.5], [0.05, 0.72], [0, 0.72]], 0, 0, 0, 40);
    for (let i = 0; i < 4; i++) k.turn('ceramic', [[0, 0], [0.08, 0], [0.12, 0.015], [0.118, 0.02], [0, 0.008]], Math.sin(i * 1.57 + 0.3) * 0.38, 0.77, Math.cos(i * 1.57 + 0.3) * 0.38, 40);
  }, [[...T0, 0], [...T0, 0.7], [0.1, -0.9, 0.2], [2.6, 1.7, 1], [0.2, 2.2, 0.4]], 0.55);
  // A rocking horse, a wheelchair, a wardrobe and a tailor's dummy.
  const horse = mover((k) => {
    for (const s of [-1, 1]) k.pipe('rot', [[s * 0.13, 0.14, -0.45], [s * 0.13, 0.03, -0.2], [s * 0.13, 0.02, 0.2], [s * 0.13, 0.14, 0.45]], 0.018, 12, 40);
    k.ball('rot', 0, 0.46, 0, 0.12, 0.13, 0.28);
    limb(k, 'rot', [0, 0.5, -0.2], [0, 0.78, -0.36], 0.07);
    k.ball('rot', 0, 0.8, -0.44, 0.065, 0.075, 0.13);
    for (const s of [-1, 1]) for (const z of [-0.17, 0.17]) limb(k, 'rot', [s * 0.06, 0.4, z], [s * 0.13, 0.06, z * 1.5], 0.026);
    for (const s of [-1, 1]) k.ball('ceramic', s * 0.055, 0.83, -0.47, 0.013, 0.013, 0.013);
    for (let i = 0; i < 9; i++) k.pipe('black', [[0, 0.86 - i * 0.035, -0.34 + i * 0.014], [0.05 * Math.sin(i * 3), 0.84 - i * 0.04, -0.27 + i * 0.012], [0.06 * Math.sin(i * 3), 0.74 - i * 0.04, -0.25 + i * 0.014]], 0.01, 6, 12);
  }, [[-3.6, -3.5, 0.6], [-1.7, -3.2, PI], [-1.7, -1.7, PI], [-0.9, 0.2, PI * 0.9], [0, 1.0, PI]], 0.3);
  const wheelchair = mover((k) => {
    for (const s of [-1, 1]) {
      k.add('chrome', new T.TorusGeometry(0.29, 0.013, 12, 64).rotateY(PI / 2), s * 0.3, 0.3, 0.06);
      k.add('rubber', new T.TorusGeometry(0.305, 0.014, 12, 64).rotateY(PI / 2), s * 0.285, 0.3, 0.06);
      for (let i = 0; i < 10; i++) k.add('chrome', new T.CylinderGeometry(0.0022, 0.0022, 0.57, 6).rotateX((i * PI) / 10), s * 0.285, 0.3, 0.06);
      k.add('rubber', new T.TorusGeometry(0.075, 0.016, 10, 36).rotateY(PI / 2), s * 0.24, 0.09, -0.34);
      k.pipe('chrome', [[s * 0.25, 0.46, -0.3], [s * 0.25, 0.68, -0.22], [s * 0.25, 0.7, 0.2], [s * 0.25, 1.0, 0.28], [s * 0.25, 0.98, 0.38]], 0.012, 10, 40);
    }
    k.box('hide', 0, 0.48, -0.03, 0.46, 0.04, 0.42, 0.014);
    k.box('hide', 0, 0.76, 0.21, 0.46, 0.44, 0.03, 0.012, 0, 0.08);
    for (const s of [-1, 1]) k.box('dark', s * 0.13, 0.1, -0.42, 0.18, 0.016, 0.12, 0.005, 0, 0.2);
  }, [[3.7, 2.2, 0.7], [2.9, 1.2, 1.2], [-3.4, 1.9, -1.9], [-1.7, -1.4, PI * 0.85], [1.4, 1.5, 0.7]], 0.36);
  const dummy = mover((k) => {
    k.turn('dark', [[0, 0], [0.2, 0], [0.2, 0.02], [0.02, 0.06], [0.018, 0.85], [0, 0.85]], 0, 0, 0, 40);
    k.turn('linen', [[0, 0.84], [0.15, 0.86], [0.165, 0.96], [0.125, 1.12], [0.165, 1.32], [0.175, 1.4], [0.1, 1.48], [0.055, 1.52], [0.052, 1.58], [0, 1.6]], 0, 0, 0, 56, 1.12, 0.78);
    k.ball('linen', 0, 1.7, 0, 0.085, 0.12, 0.1);
    k.box('velvet', 0, 1.2, 0.02, 0.36, 0.5, 0.24, 0.09);
  }, [[-4, -3.2, 0.4], [-1.7, -5, 0], [-3.9, -1.9, 0.6], [0.9, -3.4, 0.2], [-1.7, -2.6, 0]], 0.22);
  mover((k) => {
    k.box('walnut', 0, 0.95, 0, 1.1, 1.9, 0.52, 0.02);
    for (const s of [-1, 1]) {
      k.box('walnut', s * 0.27, 1, -0.265, 0.5, 1.6, 0.025, 0.014);
      k.ball('brass', s * 0.05, 1, -0.29, 0.016, 0.016, 0.016);
    }
    k.box('walnut', 0, 1.93, 0, 1.2, 0.07, 0.6, 0.02);
  }, [[-1.1, -6.6, PI], [-0.5, -6.2, PI * 0.8], [-0.4, -5.2, PI * 0.5], [3.4, -2.4, PI / 2], [0, 2.52, 0]], 0.5);
  lamp(o, -4, 0, 2.4, 1.5);
  const bulbs = [o.light(1.9, 2.2, -0.6, 0xffb56b, 15, 7), o.light(-3, 2.1, -5, 0xffa050, 9, 6), o.light(-3.9, 1.4, 2.2, 0xffb978, 8, 5), o.light(3, 2.2, -5, 0xbfd0d8, 9, 5)];
  o.rod('black', 1.9, 2.5, -0.6, 0.006, 0.42);
  o.ball('warm', 1.9, 2.26, -0.6, 0.032, 0.042, 0.032);
  const box = o.piece((k) => {
    k.box('walnut', 0, 0.06, 0, 0.22, 0.12, 0.16, 0.012);
    k.box('gold', 0, 0.124, 0, 0.1, 0.008, 0.06, 0.003);
    k.pipe('gold', [[0.11, 0.06, 0], [0.15, 0.06, 0], [0.15, 0.09, 0]], 0.006, 10, 12);
  }, 1.9, 0.77, -0.6);
  o.finish();

  const g = w.g, to = new T.Vector3(), ahead = new T.Vector3();
  let moved = 0, stage = 0, flick = 0, over = false, guest = false, spared = 0;
  const TUNE = [76, 75, 76, 75, 76, 71, 74, 72, 69];
  function seen(item, camera) {
    camera.getWorldDirection(ahead);
    item.root.getWorldPosition(to).setY(1).sub(camera.position);
    const d = to.length();
    return d < 0.4 || to.normalize().dot(ahead) > 0.44;
  }
  o.spot('box', 1.9, -0.6, 1.5, 'Wind the music box', () => {
    over = true;
    guest = true;
    box.visible = false;
    w.act('take');
    TUNE.forEach((n, i) => w.later(i * 0.3, () => w.sound.note?.(440 * 2 ** ((n - 69) / 12))));
    // Every light dies. When they return, the room has closed in.
    w.later(3, () => {
      for (const l of bulbs) o.dim(l, 0);
      w.sound.cue('thud');
      for (const q of movers) pose(q, 4);
    });
    w.later(4.6, () => {
      for (const l of bulbs) o.dim(l, 0.5);
      w.sound('scream', o.at(-1.7, -3.6));
      w.horde.lodge(w.p, [{ x: o.cx - 1.7, z: o.cz - 4.4, kind: 'woman' }, { x: o.cx + 2.4, z: o.cz - 3.4, kind: 'scary' }], { follows: true });
    });
  }, () => stage >= 3 && !over);
  o.spot('note', -3.1, -2.2, 1.3, 'Read the wall', () => w.say('“It only moves when you look away.”'), () => stage < 3);
  const here = () => w.horde.pool.some((z) => z.active && z.hp > 0);
  return {
    ...o,
    entry: { x: 0, z: 2.2, yaw: 0 },
    exit: { x: 0, z: 2.7, reach: 1.25 },
    get locked() {
      return guest && spared < 1 ? 'It won’t open' : '';
    },
    tone: [0xb9b49c, 0x3a332a, 0.17],
    torch: 26,
    step: 'tap_',
    hi: 2.7,
    movers,
    update(dt, t, camera) {
      if (!guest) {
        flick = Math.max(0, flick - dt);
        bulbs.forEach((l, i) => o.dim(l, flick > 0 ? 0.1 + 0.6 * Math.abs(Math.sin(t * 40 + i)) : 0.86 + 0.14 * Math.sin(t * 9 + i * 2)));
        for (const item of movers) {
          if (seen(item, camera)) {
            item.unseen = 0;
            continue;
          }
          item.unseen += dt;
          // Each turn of your back lets one thing take one step.
          const next = item.at + 1, wait = 0.7 + (movers.indexOf(item) % 4) * 0.45;
          if (item.unseen < wait || next > Math.min(3, stage + 1)) continue;
          const [x, z] = item.poses[next], px = w.p.x - o.cx, pz = w.p.z - o.cz;
          if (Math.hypot(x - px, z - pz) < item.r + 0.55) continue;
          to.set(o.cx + x, 1, z).sub(camera.position).normalize();
          if (to.dot(ahead) > 0.4) continue;
          pose(item, next);
          item.unseen = -1.2;
          moved++;
          if (Math.random() < 0.5) w.sound.cue(Math.random() < 0.5 ? 'creak' : 'thud');
          if (moved % 5 === 0) flick = 0.5;
        }
        stage = Math.min(3, Math.floor(moved / 6));
      } else if (!spared && over && !here()) {
        // Give the visitors time to arrive before calling it done.
        if ((flick += dt) > 7) {
          spared = 1;
          for (const l of bulbs) o.dim(l, 1);
          for (const q of movers) pose(q, 1);
          g.coins += 6650;
          w.sound.cue('felled');
          w.announce('Lease terminated', '+6,650 coins', 3.4);
        }
      }
      horse.root.rotation.x = 0.06 * Math.sin(t * 1.9) * (stage > 1 ? 1 : 0);
      void wheelchair;
      void dummy;
    },
    reset() {
      moved = stage = flick = spared = 0;
      over = guest = false;
      box.visible = true;
      for (const q of movers) pose(q, 0);
      for (const l of bulbs) o.dim(l, 1);
    },
    get state() {
      return { moved, stage, guest, spared };
    },
  };
}
