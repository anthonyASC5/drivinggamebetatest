import * as T from 'three';
import { art, lamp, picture, plant } from '../systems/Suite.js';
import { canvasMap } from '../world.js';
import { ground, sign } from './Kit.js';

// The Harbor Exchange: a trading hall that stopped mid-session. The chairman's
// key is on the gallery desk, the vault is behind the board, and a service stair
// goes up to the marksman on the roof.
const { clamp, smoothstep } = T.MathUtils, PI = Math.PI;
export function hall(w) {
  const TALL = 6.4, W = 9, BACK = -8, FRONT = 7.6;
  const o = ground(w, 1240, 0, TALL), g = w.g;
  o.floor('marble', -W, BACK, W, FRONT);
  o.roof('cream', -W, BACK, W, FRONT);
  o.wall('cream', -W, BACK, -W, FRONT);
  o.wall('cream', W, BACK, W, FRONT);
  o.wall('cream', -W, FRONT, W, FRONT);
  // The back wall opens on the vault and on the stair.
  for (const [a, b] of [[-W, -1], [1, 5.6], [6.9, W]]) o.wall('cream', a, BACK, b, BACK);
  o.box('cream', 0, 4.5, BACK, 2, 3.8, 0.2, 0);
  o.box('cream', 6.25, 4.3, BACK, 1.3, 4.2, 0.2, 0);
  // Panelling, pilasters and a deep cornice round the room.
  for (const s of [-1, 1]) {
    o.box('walnut', s * (W - 0.12), 0.75, (BACK + FRONT) / 2, 0.06, 1.5, FRONT - BACK, 0.004);
    o.box('gold', s * (W - 0.14), 1.52, (BACK + FRONT) / 2, 0.05, 0.05, FRONT - BACK, 0.01);
    for (let i = 0; i < 5; i++) {
      const z = -6.4 + i * 3.2;
      o.box('marble', s * (W - 0.24), 2.9, z, 0.32, 5.8, 0.62, 0.02);
      o.box('gold', s * (W - 0.28), 5.75, z, 0.44, 0.2, 0.78, 0.03);
      o.box('gold', s * (W - 0.28), 0.12, z, 0.42, 0.24, 0.74, 0.02);
      if (i < 4) {
        // Tall windows, black with the night outside.
        o.box('screen', s * (W - 0.11), 3.5, z + 1.6, 0.03, 3.1, 1.5, 0);
        for (const q of [-0.75, 0, 0.75]) o.box('walnut', s * (W - 0.15), 3.5, z + 1.6 + q, 0.06, 3.2, 0.06, 0.008);
        for (const y of [1.95, 3, 4, 5.05]) o.box('walnut', s * (W - 0.15), y, z + 1.6, 0.06, 0.06, 1.56, 0.008);
      }
    }
    o.box('white', s * (W - 0.2), TALL - 0.16, (BACK + FRONT) / 2, 0.4, 0.32, FRONT - BACK, 0.04);
  }
  for (const z of [BACK + 0.2, FRONT - 0.2]) o.box('white', 0, TALL - 0.16, z, W * 2, 0.32, 0.4, 0.04);
  // A glazed lantern runs down the middle of the ceiling.
  for (let i = 0; i < 8; i++) o.box('cold', 0, TALL - 0.03, -5.6 + i * 1.6, 3.1, 0.03, 1.3, 0);
  for (let i = 0; i < 9; i++) o.box('walnut', 0, TALL - 0.08, -6.4 + i * 1.6, 3.5, 0.14, 0.1, 0.01);
  for (const s of [-1, 1]) o.box('walnut', s * 1.68, TALL - 0.08, 0, 0.1, 0.14, 12.9, 0.01);
  // Front doors, from the inside.
  for (const s of [-1, 1]) {
    o.box('walnut', s * 0.72, 1.4, FRONT - 0.14, 1.36, 2.8, 0.1, 0.01);
    o.box('glass', s * 0.72, 1.85, FRONT - 0.2, 0.9, 1.4, 0.02, 0);
    o.rod('gold', s * 0.14, 1.25, FRONT - 0.24, 0.02, 0.5);
    o.box('gold', s * 1.5, 1.45, FRONT - 0.14, 0.12, 2.9, 0.16, 0.014);
  }
  o.box('gold', 0, 2.92, FRONT - 0.14, 3.1, 0.12, 0.16, 0.014);
  o.box('runner', 0, 0.012, 5.6, 2.4, 0.02, 3.6, 0.004);

  // --- The pit: an octagon of brokers' counters, open at the front ---------------------
  o.turn('walnut', [[0, 0], [2.9, 0], [2.9, 0.1], [2.8, 0.12], [0, 0.12]], 0, 0, -0.6, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + PI / 8;
    // Leave gaps facing the doors and the board.
    if (i === 1 || i === 2 || i === 5 || i === 6) continue;
    const x = Math.cos(a) * 3, z = -0.6 + Math.sin(a) * 3, ry = PI / 2 - a;
    o.box('walnut', x, 0.55, z, 2.1, 1.1, 0.5, 0.016, ry);
    o.box('marble', x, 1.12, z, 2.24, 0.05, 0.66, 0.016, ry);
    for (const q of [-0.6, 0.1, 0.7]) {
      const px = x + q * Math.cos(ry), pz = z - q * Math.sin(ry);
      o.box('dark', px, 1.34, pz, 0.46, 0.32, 0.04, 0.012, ry);
      o.box('dark', px, 1.17, pz, 0.16, 0.05, 0.12, 0.01, ry);
      o.box(q > 0.5 ? 'green' : 'red', px - Math.cos(a) * 0.026, 1.34, pz - Math.sin(a) * 0.026, 0.38, 0.012, 0.006, 0, ry);
    }
    o.solid(x - 0.78, z - 0.78, x + 0.78, z + 0.78, 1.15);
  }
  // Desks in rows either side, chairs pushed back where people ran.
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = s * 6.5, z = -4 + i * 3.1;
    o.box('walnut', x, 0.74, z, 1.9, 0.06, 0.85, 0.014);
    for (const e of [-0.72, 0.72]) o.box('walnut', x + e, 0.36, z, 0.42, 0.72, 0.78, 0.012);
    lamp(o, x + s * 0.7, 0.77, z - 0.2, 0.42);
    for (const e of [-0.45, 0.12]) {
      o.box('dark', x + e, 1.06, z - 0.12, 0.5, 0.34, 0.04, 0.012, 0.12 * e);
      o.box('dark', x + e, 0.83, z - 0.1, 0.06, 0.14, 0.05, 0.01);
      o.box('screen', x + e, 1.06, z - 0.095, 0.46, 0.3, 0.006, 0, 0.12 * e);
    }
    o.box('dark', x - 0.15, 0.785, z + 0.2, 0.42, 0.02, 0.15, 0.006, 0.1);
    for (let k = 0; k < 5; k++) o.box('paper', x - 0.7 + k * 0.33, 0.775 + k * 0.001, z + 0.25 - (k % 2) * 0.18, 0.21, 0.002, 0.297, 0, k * 1.3);
    o.box('hide', x + (i % 2 ? 0.5 : -0.2), 0.48, z + 0.95, 0.5, 0.09, 0.48, 0.03, i * 0.9);
    o.box('hide', x + (i % 2 ? 0.5 : -0.2) + 0.24 * Math.sin(i * 0.9), 0.82, z + 0.95 + 0.24 * Math.cos(i * 0.9), 0.48, 0.58, 0.08, 0.03, i * 0.9);
    o.rod('dark', x + (i % 2 ? 0.5 : -0.2), 0.24, z + 0.95, 0.025, 0.44);
    o.turn('dark', [[0, 0], [0.26, 0], [0.26, 0.03], [0.03, 0.06], [0, 0.06]], x + (i % 2 ? 0.5 : -0.2), 0, z + 0.95, 24);
    o.solid(x - 0.95, z - 0.43, x + 0.95, z + 0.43, 0.8);
  }
  // Slips of paper, dropped in the last minute of trading.
  for (let i = 0; i < 130; i++) {
    const a = i * 2.4, r = 0.5 + 6.4 * Math.sqrt(((i * 37) % 130) / 130);
    o.box(i % 7 ? 'paper' : 'gold', Math.cos(a) * r, (r < 2.8 ? 0.125 : 0.004) + i * 0.0002, 0.2 + Math.sin(a) * r * 0.88, 0.14, 0.001, 0.2, 0, i * 1.9);
  }
  // --- Chairman's desk on a dais, front left ----------------------------------------------
  o.box('walnut', -6.6, 0.1, 5.6, 4.4, 0.2, 3.2, 0.02);
  o.box('walnut', -6.6, 0.62, 5.5, 2.3, 0.84, 1.05, 0.03);
  o.box('hide', -6.6, 1.05, 5.5, 2.1, 0.012, 0.86, 0.004);
  o.box('hide', -6.6, 0.95, 6.8, 0.8, 1.3, 0.2, 0.06);
  lamp(o, -7.4, 1.05, 5.5, 0.5);
  picture(o, -6.6, 3.1, FRONT - 0.12, PI, 1.7, 1.2, art(1887));
  o.solid(-7.8, 4.95, -5.4, 6.05, 1.1);
  const key = o.piece((k) => {
    k.add('gold', new T.TorusGeometry(0.035, 0.008, 12, 36), 0, 0.01, 0, 0, PI / 2);
    k.box('gold', 0.09, 0.01, 0, 0.13, 0.012, 0.014, 0.003);
    for (const x of [0.125, 0.148]) k.box('gold', x, 0.01, 0.018, 0.012, 0.01, 0.03, 0.002);
  }, -6.25, 1.062, 5.3);
  key.scale.setScalar(1.5);
  plant(o, 8.2, 0, 6.8, 1.9, 4);
  plant(o, 3.4, 0, 7, 1.7, 8);
  // --- Vault, straight ahead behind the board ------------------------------------------------
  o.floor('tread', -1.9, -11.6, 1.9, BACK);
  o.roof('dark', -1.9, -11.6, 1.9, BACK, 2.7);
  o.wall('dark', -1.9, -11.6, -1.9, BACK, { h: 2.7 });
  o.wall('dark', 1.9, -11.6, 1.9, BACK, { h: 2.7 });
  o.wall('dark', -1.9, -11.6, 1.9, -11.6, { h: 2.7 });
  for (const s of [-1, 1]) for (let r = 0; r < 6; r++) for (let i = 0; i < 6; i++) {
    o.box('steel', s * 1.78, 0.3 + r * 0.38, -11.2 + i * 0.52, 0.03, 0.34, 0.48, 0.008);
    o.add('gold', new T.CylinderGeometry(0.02, 0.02, 0.02, 16).rotateZ(PI / 2), s * 1.755, 0.3 + r * 0.38, -11.2 + i * 0.52);
  }
  const bullion = o.piece((k) => {
    k.box('dark', 0, 0.16, 0, 1.6, 0.32, 0.8, 0.02);
    for (let y = 0; y < 5; y++) for (let i = 0; i < 6 - y; i++) for (const z of [-0.18, 0.18]) k.box('gold', (i - (5 - y) / 2) * 0.23, 0.36 + y * 0.085, z, 0.21, 0.075, 0.32, 0.014);
  }, 0, 0, -10.8);
  const frameRing = new T.TorusGeometry(1.22, 0.16, 24, 72);
  o.add('steel', frameRing, 0, 1.3, BACK + 0.12);
  // The round door, hung on its left edge.
  const door = o.piece((k) => {
    k.add('steel', new T.CylinderGeometry(1.12, 1.18, 0.34, 72).rotateX(PI / 2), 1.15, 0, 0);
    k.add('dark', new T.CylinderGeometry(0.86, 0.86, 0.06, 72).rotateX(PI / 2), 1.15, 0, 0.18);
    k.add('gold', new T.TorusGeometry(0.4, 0.028, 16, 60), 1.15, 0, 0.3);
    for (let i = 0; i < 3; i++) k.box('gold', 1.15, 0, 0.3, 0.8, 0.04, 0.035, 0.012, 0, 0, (i * PI) / 3);
    for (let i = 0; i < 12; i++) k.add('steel', new T.CylinderGeometry(0.045, 0.045, 0.1, 20).rotateX(PI / 2), 1.15 + Math.cos((i * PI) / 6) * 0.98, Math.sin((i * PI) / 6) * 0.98, 0.2);
  }, -1.15, 1.3, BACK + 0.12);
  const seal = o.solid(-1.05, BACK - 0.1, 1.05, BACK + 0.3);
  // --- Service stair to the roof, on the right of the board ----------------------------------
  o.floor('tread', 5.6, -10.4, 6.9, BACK);
  for (const x of [5.6, 6.9]) o.wall('smooth', x, -10.4, x, BACK, { h: 4.4 });
  o.wall('smooth', 5.6, -10.4, 6.9, -10.4, { h: 4.4 });
  for (let i = 0; i < 7; i++) o.box('tread', 6.25, 0.1 + i * 0.2, -8.7 - i * 0.24, 1.16, 0.2 + i * 0.4, 0.26, 0.006);
  o.solid(5.6, -10.4, 6.9, -8.5);
  o.place(sign('ROOF', { w: 0.9, h: 0.26, lit: 2.2, ink: '#fff', font: '300 150px Inter,Helvetica,Arial' }), 6.25, 2.42, BACK + 0.12);
  // --- The board ------------------------------------------------------------------------------
  const board = canvasMap(1024, 256, () => {}), ink = board.image.getContext('2d');
  o.box('dark', 0, 4.35, BACK + 0.2, 10.4, 2.6, 0.16, 0.02);
  o.box('gold', 0, 3.0, BACK + 0.22, 10.6, 0.08, 0.2, 0.02);
  o.box('gold', 0, 5.7, BACK + 0.22, 10.6, 0.08, 0.2, 0.02);
  const wall = new T.Mesh(new T.PlaneGeometry(10.1, 2.45), new T.MeshBasicMaterial({ map: board, color: new T.Color(1.7, 1.7, 1.7) }));
  o.place(wall, 0, 4.35, BACK + 0.29);
  const stocks = ['HARBOR', 'MARINER', 'RUULA', 'BUNKERS', 'WATER', 'AMMO', 'DIESEL', 'TINNED', 'GOLD', 'HOPE', 'REALTY', 'PARKS'];
  let shown = -1;
  function paint(t) {
    const beat = Math.floor(t * 1.5);
    if (beat === shown) return;
    shown = beat;
    ink.fillStyle = '#050607';
    ink.fillRect(0, 0, 1024, 256);
    ink.font = '300 24px Helvetica,Arial';
    stocks.forEach((name, i) => {
      const x = 24 + (i % 3) * 336, y = 52 + Math.floor(i / 3) * 54, up = ['AMMO', 'WATER', 'TINNED', 'BUNKERS'].includes(name), n = Math.abs(Math.sin(beat * 0.7 + i * 5.1));
      // A few tiles have failed for good.
      if (i === 10 || (i === 6 && beat % 3)) return;
      ink.fillStyle = '#e8e4d8';
      ink.fillText(name, x, y);
      ink.fillStyle = up ? '#7dffb0' : '#ff5648';
      ink.fillText((up ? '+' : '−') + (up ? 400 + n * 520 : 80 + n * 19.9).toFixed(1) + '%', x + 176, y);
    });
    board.needsUpdate = true;
  }
  paint(0);
  o.place(sign('HARBOR EXCHANGE · 1887', { w: 4.6, h: 0.3, ink: '#c9a45a', font: '400 62px Georgia', px: 1024 }), 0, 2.78, BACK + 0.32);

  // --- Light ----------------------------------------------------------------------------------
  o.light(0, 5.7, 3.6, 0xdfe9ff, 90, 13);
  o.light(0, 5.5, -3, 0xffe3ba, 90, 13);
  for (const s of [-1, 1]) o.light(s * 6.4, 2.6, -0.8, 0xffc888, 46, 9);
  o.light(-6.6, 2.4, 5, 0xffbe78, 24, 6);
  o.light(5.4, 3, 4.6, 0xffd0a0, 26, 7);
  o.light(0, 2.3, -9.9, 0xffd890, 26, 6);
  o.finish();

  // --- State ----------------------------------------------------------------------------------
  let hasKey = false, open = 0, want = 0, empty = false, residents = [];
  const add = (x, z, kind) => ({ x: o.cx + x, z: o.cz + z, kind });
  const fresh = () => (residents = [add(-0.8, -1.2, 'medium'), add(1.1, 0.2, 'slow'), add(4.6, -3.2, 'woman'), add(-4.4, -5.6, 'police'), add(4.9, 2.4, 'medium'), add(-4.4, -1, 'slow'), add(3.2, -6.4, 'green')]);
  fresh();
  o.spot('key', -6.25, 5.3, 1.9, 'Take the vault key', () => {
    hasKey = true;
    key.visible = false;
    w.act('take');
    w.sound.cue('keys');
    w.say('Vault key · The vault is under the board');
  }, () => !hasKey);
  o.spot('vault', 0, BACK + 0.9, 1.8, () => (hasKey ? 'Open the vault' : 'Vault · Locked'), () => {
    w.act('door');
    if (!hasKey) {
      w.sound.cue('locked');
      return w.say('Locked · The chairman kept the key on his desk');
    }
    want = 1;
    w.sound.cue('crank');
  }, () => !want);
  o.spot('gold', 0, -10.8, 1.7, 'Take the bullion', () => {
    empty = true;
    bullion.visible = false;
    w.act('take');
    w.sound.cue('jackpot');
    g.coins += 7500;
    g.armor = 75;
    w.announce('Vault cleared', '+7,500 coins · Body armor', 3.4);
    w.say(w.acquire('M4'));
  }, () => open > 0.9 && !empty);
  o.spot('roof', 6.25, BACK + 0.4, 1.3, 'Take the stairs to the roof', () => w.toRoof());
  return {
    ...o,
    entry: { x: 0, z: 6.2, yaw: 0 },
    exit: { x: 0, z: 6.9, reach: 1.05 },
    exitTitle: 'Leave the Exchange',
    tone: [0xf2e8d8, 0x6a5e50, 0.4],
    torch: 9,
    step: 'tap_',
    hi: TALL,
    get residents() {
      return residents;
    },
    update(dt, t) {
      paint(t);
      if (open !== want) {
        open = clamp(open + dt / 2.2, 0, 1);
        door.rotation.y = -1.9 * smoothstep(open, 0.25, 1);
        seal.disabled = open > 0.8;
      }
    },
    reset() {
      hasKey = empty = false;
      open = want = 0;
      door.rotation.y = 0;
      seal.disabled = false;
      key.visible = bullion.visible = true;
      fresh();
    },
  };
}
