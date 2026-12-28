import * as T from 'three';
import { lightingFixtures } from '../graphics.js';
import { canvasMap } from '../world.js';
import { worldGun } from '../weapons/Arsenal.js';
import { batch, crown, base as skirting, fabrics, lamp } from './Suite.js';

// The inside of Harbor Arms: a brick shop, 9 by 9 metres, with the counter
// across the back, a workbench on the left and stock on every wall.
const PI = Math.PI,
  H = 3.5,
  W = 4.5;
export function armory(scene, make) {
  const root = new T.Group();
  root.position.set(450, 0, 450);
  scene.add(root);
  const k = batch(3);
  k.box('planks', 0, -0.03, 0, 9, 0.06, 9, 0);
  k.box('ceiling', 0, H + 0.03, 0, 9.2, 0.06, 9.2, 0);
  k.box('brick', 0, H / 2, -W - 0.05, 9.2, H, 0.1, 0);
  for (const s of [-1, 1]) {
    k.box('brick', s * (W + 0.05), H / 2, 0, 0.1, H, 9.2, 0);
    k.box('brick', s * 2.65, H / 2, W + 0.05, 3.8, H, 0.1, 0);
    k.run('walnut', skirting, s * W, s > 0 ? -W : W, s * W, s > 0 ? W : -W, 0, -1);
    k.run('walnut', crown, s * W, s > 0 ? -W : W, s * W, s > 0 ? W : -W, H, -1);
  }
  k.box('brick', 0, 2.92, W + 0.05, 1.5, 1.16, 0.1, 0);
  for (const z of [-3, -0.6, 1.8, 4.1]) {
    k.box('walnut', 0, H - 0.13, z, 9, 0.24, 0.2, 0.02);
    for (const s of [-1, 1]) k.box('iron', s * 4.38, H - 0.34, z, 0.2, 0.2, 0.1, 0.02);
  }
  // Conduit and duct along the ceiling.
  k.rod('chrome', 3.3, H - 0.42, 0, 0.17, 8.9, 'z', 40);
  for (let i = 0; i < 9; i++) k.add('chrome', new T.TorusGeometry(0.175, 0.012, 10, 40), 3.3, H - 0.42, -4 + i);
  k.pipe('iron', [[-4.42, 0.3, 3.4], [-4.42, 2.4, 3.4], [-4.42, 3.1, 3.3], [-4.3, 3.22, 2.6], [-2.4, 3.24, 0.4]], 0.016, 10, 60);
  // Front door, inside face: frame and sidelights. The leaf is hung separately.
  for (const s of [-1, 1]) k.box('walnut', s * 0.68, 1.15, W, 0.14, 2.34, 0.18, 0.014);
  k.box('walnut', 0, 2.34, W, 1.5, 0.12, 0.18, 0.014);
  k.box('exit', 0, 2.56, W - 0.04, 0.44, 0.13, 0.04, 0.01);
  k.box('hide', 0, 0.008, 3.7, 1.3, 0.016, 0.8, 0.004);
  // --- Counter: walnut carcass, glass top and front, lit shelves with sidearms.
  k.box('walnut', 0, 0.36, -1.3, 4.6, 0.7, 0.72, 0.014);
  k.box('walnut', 0, 0.07, -0.92, 4.66, 0.14, 0.05, 0.012);
  for (let i = 0; i < 6; i++) {
    k.box('walnut', -1.9 + i * 0.76, 0.4, -0.93, 0.62, 0.46, 0.02, 0.008);
    for (const e of [-1, 1]) k.box('brass', -1.9 + i * 0.76 + e * 0.31, 0.4, -0.922, 0.014, 0.48, 0.016, 0.004);
  }
  k.box('glass', 0, 0.89, -0.945, 4.56, 0.36, 0.008, 0);
  k.box('glass', 0, 1.075, -1.3, 4.6, 0.012, 0.74, 0);
  for (const x of [-2.29, -0.76, 0.76, 2.29]) for (const z of [-0.95, -1.65]) k.box('brass', x, 0.89, z, 0.022, 0.37, 0.022, 0.006);
  for (const z of [-0.95, -1.65]) for (const y of [0.715, 1.075]) k.box('brass', 0, y, z, 4.62, 0.02, 0.026, 0.006);
  k.box('velvet', 0, 0.72, -1.3, 4.5, 0.02, 0.66, 0.004);
  k.box('shade', 0, 1.055, -1.62, 4.3, 0.018, 0.03, 0.004);
  k.box('walnut', 1.62, 1.1, -1.34, 1.1, 0.05, 0.74, 0.014);
  // Till, bell, ashtray, cleaning mat and rags.
  k.box('iron', 1.72, 1.24, -1.42, 0.42, 0.22, 0.4, 0.03);
  k.box('iron', 1.72, 1.4, -1.5, 0.38, 0.16, 0.06, 0.02, 0, 0.35);
  for (let i = 0; i < 12; i++) k.box(i % 3 ? 'paper' : 'red', 1.6 + (i % 4) * 0.08, 1.352 - Math.floor(i / 4) * 0.004, -1.3 + Math.floor(i / 4) * 0.065, 0.055, 0.02, 0.045, 0.007);
  k.turn('brass', [[0, 0], [0.05, 0], [0.052, 0.012], [0.042, 0.036], [0.01, 0.05], [0.006, 0.062], [0, 0.064]], 1.3, 1.125, -1.1, 32);
  k.turn('glass', [[0, 0], [0.07, 0], [0.075, 0.03], [0.066, 0.032], [0.06, 0.01], [0, 0.01]], -0.62, 1.08, -1.42, 32);
  k.box('teal', -0.1, 1.086, -1.24, 0.62, 0.008, 0.36, 0.003);
  for (let i = 0; i < 5; i++) k.rod('brass', 0.32, 1.094, -1.34 + i * 0.035, 0.006, 0.05, 'x', 12);
  // --- Back wall: pegboard behind the dealer, with a neon sign.
  k.box('walnut', 0, 1.95, -W + 0.03, 6.3, 2.3, 0.05, 0.01);
  k.box('peg', 0, 1.95, -W + 0.06, 6.1, 2.12, 0.03, 0.004);
  k.box('walnut', 0, 0.42, -4.14, 6.3, 0.84, 0.66, 0.014);
  k.box('planks', 0, 0.86, -4.14, 6.4, 0.05, 0.72, 0.012);
  for (let i = 0; i < 9; i++) {
    k.box('walnut', -2.76 + i * 0.69, 0.42, -3.8, 0.6, 0.66, 0.024, 0.008);
    k.rod('brass', -2.76 + i * 0.69, 0.6, -3.77, 0.008, 0.16, 'x');
  }
  crates(-2.6, 0.89, -4.2);
  crates(2.3, 0.89, -4.2);
  function crates(x, y, z) {
    for (let i = 0; i < 9; i++) {
      const row = i < 5 ? 0 : 1, m = ['red', 'teal', 'paper', 'black'][(i * 3) % 4];
      k.box(m, x + ((i % 5) + row * 0.5) * 0.16, y + 0.045 + row * 0.092, z + 0.012 * Math.sin(i * 5), 0.145, 0.088, 0.11, 0.004, 0.06 * Math.sin(i * 3));
      k.box('paper', x + ((i % 5) + row * 0.5) * 0.16, y + 0.045 + row * 0.092, z + 0.06, 0.09, 0.04, 0.012, 0.001);
    }
  }
  // --- Right wall: shelving with ammunition cans, helmets and vests.
  for (let r = 0; r < 5; r++) k.box('planks', 4.2, 0.18 + r * 0.55, -0.4, 0.5, 0.04, 5.2, 0.008);
  for (const z of [-2.98, -1.26, 0.46, 2.18]) for (const x of [3.98, 4.42]) k.box('iron', x, 1.3, z, 0.05, 2.6, 0.05, 0.008);
  for (let i = 0; i < 26; i++) {
    const r = i % 4, z = -2.72 + ((i * 0.61) % 4.7), y = 0.2 + r * 0.55;
    if (i % 3 === 0) {
      k.box('iron', 4.2, y + 0.11, z, 0.17, 0.22, 0.31, 0.012, 0.08 * Math.sin(i));
      k.box('iron', 4.2, y + 0.226, z, 0.18, 0.02, 0.32, 0.006, 0.08 * Math.sin(i));
      k.pipe('chrome', [[4.2, y + 0.23, z - 0.07], [4.2, y + 0.29, z - 0.05], [4.2, y + 0.29, z + 0.05], [4.2, y + 0.23, z + 0.07]], 0.007, 8, 16);
    } else for (let j = 0; j < 3; j++) k.box(['red', 'paper', 'teal'][(i + j) % 3], 4.18, y + 0.05 + j * 0.096, z + 0.01 * j, 0.2, 0.09, 0.16, 0.004, 0.05 * j);
  }
  for (const z of [-2.2, -0.4, 1.4]) {
    k.ball('black', 4.18, 2.5, z, 0.13, 0.12, 0.155);
    k.add('black', new T.TorusGeometry(0.13, 0.014, 10, 40), 4.18, 2.46, z, 0, PI / 2, 0, 1, 1.18, 1);
  }
  // --- Left wall: workbench with vise, drawers, lamp and tools on pegs.
  k.box('planks', -3.95, 0.92, 1.0, 1.0, 0.08, 2.9, 0.014);
  for (const z of [-0.32, 2.32]) for (const x of [-4.36, -3.56]) k.box('walnut', x, 0.44, z, 0.1, 0.88, 0.1, 0.012);
  k.box('planks', -3.95, 0.24, 1.0, 0.86, 0.04, 2.7, 0.01);
  k.box('red', -3.95, 0.56, 2.0, 0.7, 0.56, 0.7, 0.02);
  for (let i = 0; i < 4; i++) {
    k.box('red', -3.585, 0.36 + i * 0.135, 2.0, 0.02, 0.12, 0.64, 0.006);
    k.rod('chrome', -3.56, 0.38 + i * 0.135, 2.0, 0.008, 0.4, 'z');
  }
  k.box('peg', -W + 0.03, 1.85, 1.0, 0.04, 1.5, 2.9, 0.006);
  k.box('teal', -3.9, 0.965, 0.9, 0.62, 0.012, 1.3, 0.004);
  // Vise.
  k.box('iron', -3.8, 1.0, -0.12, 0.2, 0.08, 0.24, 0.02);
  k.box('iron', -3.8, 1.1, -0.2, 0.2, 0.14, 0.06, 0.012);
  k.box('iron', -3.8, 1.1, -0.04, 0.2, 0.14, 0.06, 0.012);
  k.rod('chrome', -3.8, 1.06, 0.1, 0.014, 0.26, 'z');
  k.rod('chrome', -3.8, 1.06, 0.22, 0.008, 0.2, 'x');
  const lampAt = [[-4.3, 0.96, 1.9], [-4.3, 1.45, 1.75], [-3.95, 1.78, 1.45], [-3.86, 1.7, 1.3]];
  k.pipe('iron', lampAt, 0.012, 10, 40);
  k.turn('red', [[0.03, 0.1], [0.05, 0.08], [0.11, 0], [0.105, 0], [0.045, 0.075], [0, 0.09]], -3.86, 1.62, 1.28, 36);
  k.ball('bulb', -3.86, 1.65, 1.28, 0.034, 0.04, 0.034);
  // Hand tools hung in rows.
  for (let i = 0; i < 11; i++) {
    const z = -0.2 + i * 0.24, y = 2.2 - (i % 3) * 0.05;
    k.rod('iron', -4.44, y + 0.12, z, 0.006, 0.05, 'x', 10);
    if (i % 3 === 0) {
      k.box('chrome', -4.42, y, z, 0.012, 0.22, 0.022, 0.005);
      k.add('chrome', new T.TorusGeometry(0.018, 0.007, 10, 24), -4.42, y + 0.12, z, PI / 2);
      k.add('chrome', new T.TorusGeometry(0.018, 0.007, 10, 24, 4.6), -4.42, y - 0.125, z, PI / 2);
    } else if (i % 3 === 1) {
      k.rod(i % 2 ? 'red' : 'teal', -4.42, y + 0.05, z, 0.015, 0.11, 'y', 16);
      k.rod('chrome', -4.42, y - 0.08, z, 0.004, 0.16, 'y', 10);
    } else {
      k.box('chrome', -4.42, y - 0.06, z, 0.012, 0.16, 0.05, 0.005);
      for (const e of [-1, 1]) k.pipe('red', [[-4.42, y + 0.02, z], [-4.42, y + 0.07, z + e * 0.03], [-4.42, y + 0.16, z + e * 0.02]], 0.008, 10, 18);
    }
  }
  for (let i = 0; i < 6; i++) k.turn(['glass', 'red', 'brass'][i % 3], [[0, 0], [0.028, 0], [0.03, 0.09], [0.012, 0.115], [0.012, 0.14], [0, 0.14]], -4.32, 0.96, 0.1 + i * 0.09, 24);
  // --- Floor furniture: a safe, stools, a rug, crates and a target.
  k.box('iron', 3.7, 0.72, -3.7, 1.1, 1.44, 1.0, 0.04);
  k.box('iron', 3.7, 0.72, -3.18, 0.96, 1.28, 0.06, 0.02);
  k.add('chrome', new T.TorusGeometry(0.12, 0.012, 12, 40), 3.6, 0.8, -3.1);
  for (let i = 0; i < 3; i++) k.rod('chrome', 3.6, 0.8, -3.1, 0.008, 0.24, 'y', 12), k.box('chrome', 3.6, 0.8, -3.1, 0.24, 0.014, 0.014, 0.004, 0, 0, (i * PI) / 3);
  k.turn('brass', [[0, 0], [0.05, 0], [0.05, 0.03], [0, 0.03]], 3.9, 1.05, -3.12, 32);
  k.box('runner', 0, 0.006, 1.2, 3.0, 0.014, 2.2, 0.003);
  for (const x of [-0.95, 0.95]) {
    k.turn('iron', [[0, 0], [0.2, 0], [0.2, 0.015], [0.03, 0.05], [0.028, 0.66], [0.13, 0.68], [0, 0.68]], x, 0, -0.45, 40);
    k.turn('hide', [[0, 0], [0.18, 0], [0.2, 0.03], [0.19, 0.07], [0, 0.085]], x, 0.68, -0.45, 48);
    k.add('chrome', new T.TorusGeometry(0.17, 0.011, 10, 48), x, 0.26, -0.45, 0, PI / 2);
  }
  for (const [x, y, z, s, a] of [[3.5, 0.26, 3.6, 0.52, 0.2], [3.98, 0.22, 3.0, 0.44, -0.15], [3.56, 0.7, 3.62, 0.36, 0.5]]) {
    k.box('planks', x, y, z, s * 1.35, s, s, 0.012, a);
    for (const e of [-1, 1]) k.box('walnut', x + e * 0.5 * s * Math.cos(a), y, z - e * 0.5 * s * Math.sin(a), 0.05, s + 0.02, s + 0.03, 0.008, a);
  }
  for (const x of [-1.5, 1.5]) {
    k.rod('iron', x, H - 0.45, 0.4, 0.008, 0.9);
    k.turn('teal', [[0.03, 0.2], [0.06, 0.17], [0.22, 0.02], [0.23, 0], [0.215, 0], [0.05, 0.155], [0, 0.17]], x, H - 1.02, 0.4, 56);
    k.ball('bulb', x, H - 0.94, 0.4, 0.045, 0.055, 0.045);
  }
  lamp(k, -2.05, 1.08, -1.4, 0.44);
  const shell = k.end();
  root.add(shell);
  // Printed matter: neon over the counter, a range target and a price board.
  const sheet = (w, h, x, y, z, ry, draw, bright = 0) => {
    const map = canvasMap(512, Math.round((512 * h) / w), draw), m = new T.Mesh(new T.PlaneGeometry(w, h), bright ? new T.MeshBasicMaterial({ map, transparent: true, color: new T.Color(bright, bright, bright), depthWrite: false }) : new T.MeshStandardMaterial({ map, roughness: 0.85 }));
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.layers.set(1);
    root.add(m);
  };
  sheet(2.3, 0.5, 0, 3.2, -4.38, 0, (c) => {
    c.shadowColor = '#ff4a22';
    c.shadowBlur = 22;
    c.strokeStyle = '#ffb08a';
    c.lineWidth = 5;
    c.textAlign = 'center';
    c.font = '700 84px Arial';
    for (let i = 0; i < 3; i++) c.strokeText('HARBOR ARMS', 256, 86, 490);
  }, 2.4);
  sheet(0.62, 0.86, -2.7, 1.75, W - 0.005, PI, (c) => {
    c.fillStyle = '#cfc4a8';
    c.fillRect(0, 0, 512, 720);
    c.strokeStyle = '#1d1a16';
    c.lineWidth = 5;
    for (let r = 40; r < 250; r += 40) c.beginPath(), c.arc(256, 340, r, 0, 7), c.stroke();
    c.fillStyle = '#1d1a16';
    c.beginPath(), c.arc(256, 340, 40, 0, 7), c.fill();
    for (let i = 0; i < 9; i++) c.beginPath(), c.arc(256 + 90 * Math.sin(i * 5.1), 340 + 80 * Math.cos(i * 3.3), 7, 0, 7), c.fill();
  });
  sheet(1.1, 0.72, 2.7, 1.8, W - 0.005, PI, (c) => {
    c.fillStyle = '#17201c';
    c.fillRect(0, 0, 512, 335);
    c.fillStyle = '#d9d4c4';
    c.font = '34px Georgia';
    ['P90  ·  700', 'AK-47  ·  500', 'LMG  ·  1,200', 'M4  ·  900', 'Bench work by arrangement'].forEach((t, i) => c.fillText(t, 36, 62 + i * 56));
  });
  // Stock on the walls and under the glass.
  const show = (name, x, y, z, ry, s = 1, rz = 0) => {
    const g = worldGun(name);
    g.position.set(x, y, z);
    g.rotation.set(0, ry, rz);
    g.scale.setScalar(s);
    root.add(g);
    return g;
  };
  for (const [name, x, y] of [['AK-47', -1.7, 2.55], ['M4', -0.35, 2.55], ['LMG', 1.3, 2.52], ['P90', -2.15, 2.0], ['Sniper', 0.2, 2.02], ['AK-47', 1.9, 1.98], ['M4', -1.3, 1.5], ['P90', 0.7, 1.45], ['Desert Eagle', 2.3, 1.45]]) show(name, x, y, -4.36, PI / 2, 1.0);
  for (const [name, z, y] of [['Bat', 2.0, 1.55], ['Crowbar', 1.1, 1.5]]) show(name, -4.4, y, z, 0, 0.85);
  for (const [i, x] of [-1.75, -1.15, 0.5, 1.15].entries()) show('Desert Eagle', x, 0.755, -1.28, 1.1 + i * 0.5, 0.9, PI / 2);
  show('Knife', -0.25, 0.75, -1.3, 0.8, 0.9, PI / 2);
  show('Karambit', 0.12, 0.75, -1.24, 2, 0.9, PI / 2);
  // The leaf itself, glazed and barred.
  const leafKit = batch(3);
  leafKit.box('walnut', 0.61, 0.4, 0, 1.2, 0.78, 0.055, 0.01);
  leafKit.box('walnut', 0.61, 2.14, 0, 1.2, 0.26, 0.055, 0.01);
  for (const x of [0.08, 1.14]) leafKit.box('walnut', x, 1.4, 0, 0.15, 1.3, 0.055, 0.01);
  leafKit.box('glass', 0.61, 1.4, 0, 0.94, 1.26, 0.01, 0);
  for (let i = 0; i < 5; i++) leafKit.rod('brass', 0.29 + i * 0.16, 1.4, 0, 0.009, 1.26);
  for (const s of [-1, 1]) {
    leafKit.box('walnut', 0.61, 0.4, s * 0.03, 0.86, 0.5, 0.02, 0.008);
    leafKit.box('brass', 1.12, 1.04, s * 0.034, 0.06, 0.26, 0.012, 0.005);
    leafKit.pipe('brass', [[1.12, 0.96, s * 0.04], [1.12, 0.97, s * 0.1], [1.12, 1.11, s * 0.1], [1.12, 1.12, s * 0.04]], 0.011, 12, 24);
  }
  const leaf = leafKit.end(), pivot = new T.Group();
  pivot.add(leaf);
  pivot.position.set(-0.61, 0, W + 0.02);
  root.add(pivot);
  const dusk = new T.Mesh(new T.PlaneGeometry(2.6, 2.8), new T.MeshBasicMaterial({ color: 0x0b1018 }));
  dusk.position.set(0, 1.2, W + 0.5);
  dusk.rotation.y = PI;
  dusk.layers.set(1);
  root.add(dusk);
  // --- The dealer, who puts his rag down when you come close.
  const dealer = make('dealer');
  dealer.root.position.set(0, 0, -2.02);
  dealer.root.rotation.y = PI;
  root.add(dealer.root);
  const lights = [[-1.5, 2.45, 0.4, 0xffc48a, 26, 8], [1.5, 2.45, 0.4, 0xffc48a, 26, 8], [0, 2.7, -3.2, 0xffb27a, 22, 6], [-3.8, 1.55, 1.2, 0xffe2bd, 10, 4], [3.6, 2.3, -0.6, 0xffc999, 12, 5], [0, 1.3, -1.0, 0xffd3a0, 5, 3]].map(([x, y, z, c, p, r]) => {
    const l = lightingFixtures.fixture(c, p, r);
    l.userData = { indoor: true, off: true };
    l.position.set(450 + x, y, 450 + z);
    return l;
  });
  root.visible = false;
  // Player-sized footprints: x0, x1, z0, z1.
  const solids = [[-2.4, 2.4, -4.5, -0.88], [3.85, 4.5, -3.2, 2.3], [2.9, 4.5, -4.5, -3.0], [-4.5, -3.35, -0.55, 2.55], [3.0, 4.5, 2.6, 4.5], [-1.14, -0.76, -0.66, -0.24], [0.76, 1.14, -0.66, -0.24], [-2.4, -2.2, -4.5, -1.7]];
  const eye = new T.Vector3();
  let act = null, left = 0, mood = 'polish';
  return {
    root,
    lights,
    dealer,
    pivot,
    door: new T.Vector3(450, 0, 454.2),
    counter: new T.Vector3(450, 0, 448.7),
    bench: new T.Vector3(446.5, 0, 451),
    // Where the customised weapon floats, over the mat.
    display: new T.Vector3(446.1, 1.24, 450.95),
    // Slide along the furniture and stay between the walls.
    move(p, dx, dz) {
      const free = (x, z) => Math.abs(x) < 4.2 && Math.abs(z) < 4.2 && !solids.some(([a, b, c, d]) => x > a - 0.24 && x < b + 0.24 && z > c - 0.24 && z < d + 0.24);
      const x = p.x - 450, z = p.z - 450;
      if (free(x + dx, z)) p.x += dx;
      if (free(p.x - 450, z + dz)) p.z += dz;
    },
    perform(name) {
      act = name;
      left = dealer.length(name);
      dealer.play(name, 0, true);
    },
    update(dt, camera, busy) {
      const near = eye.copy(camera).distanceTo(dealer.root.getWorldPosition(new T.Vector3())) < 3.4;
      if (act && (left -= dt) <= 0) act = null;
      mood = act ?? (busy ? 'talk' : near ? 'counter' : 'polish');
      dealer.play(mood, dt);
      dealer.watch(camera, dt, near || busy ? 5 : 0.1, 0.9);
    },
  };
}
