import * as T from 'three';
import { canvasMap } from '../world.js';
import { armchair, plant } from '../systems/Suite.js';
import { ground, sign } from './Kit.js';
import { beat } from './Beat.js';

// RUULA Records: a control room looking through glass into a live room. Press
// play on the desk and the whole block hears it.
const { clamp, lerp, smoothstep } = T.MathUtils;
const ease = (x) => smoothstep(x, 0, 1);
const WAVES = [7, 9, 12];
export function studio(w) {
  const o = ground(w, 740, 0, 3.1), { m } = o, PI = Math.PI;
  // --- Shell: control room 9 by 7, live room 9 by 5, lobby 3 by 3 ---------------
  o.floor('planks', -4.5, -3.5, 4.5, 3.5);
  o.floor('runner', -4.5, -8.7, 4.5, -3.5);
  o.floor('cast', -1.5, 3.5, 1.5, 7);
  for (const [a, b, c, d] of [[-4.5, -3.5, 4.5, 3.5], [-4.5, -8.7, 4.5, -3.5], [-1.5, 3.5, 1.5, 7]]) o.roof('foam', a, b, c, d);
  const plum = 'foam2';
  o.wall('walnut', -4.5, -3.5, -4.5, 3.5);
  o.wall('walnut', 4.5, -3.5, 4.5, 3.5);
  o.wall('walnut', -4.5, 3.5, -0.62, 3.5);
  o.wall('walnut', 0.62, 3.5, 4.5, 3.5);
  o.wall('walnut', -0.62, 3.5, 0.62, 3.5, { h: 0.9, y: 2.2, solid: false });
  o.wall('foam', -4.5, -8.7, -4.5, -3.5);
  o.wall('foam', 4.5, -8.7, 4.5, -3.5);
  o.wall('foam', -4.5, -8.7, 4.5, -8.7);
  o.wall('brick', -1.5, 3.5, -1.5, 7);
  o.wall('brick', 1.5, 3.5, 1.5, 7);
  o.wall('brick', -1.5, 7, 1.5, 7);
  // Window between the rooms, with a door at its right.
  o.wall('walnut', -4.5, -3.5, 2.9, -3.5, { h: 0.95 });
  o.wall('walnut', -4.5, -3.5, 4.5, -3.5, { h: 0.65, y: 2.45, solid: false });
  o.wall('walnut', 3.95, -3.5, 4.5, -3.5);
  o.box('walnut', 2.95, 1.55, -3.5, 0.12, 3.1, 0.24, 0.01);
  o.box('glass', -0.8, 1.7, -3.47, 7.4, 1.5, 0.012, 0);
  o.box('glass', -0.8, 1.7, -3.56, 7.4, 1.5, 0.012, 0, 0, 0.06);
  // Acoustic wedges on the live room walls, slats and bass traps in here.
  const wedge = new T.ConeGeometry(0.16, 0.13, 4, 1).rotateY(PI / 4);
  for (let y = 0; y < 9; y++) for (let i = 0; i < 38; i++) o.add((i + y) % 2 ? 'foam' : plum, wedge, -4.3 + i * 0.232, 0.55 + y * 0.232, -8.55, 0, PI / 2);
  for (const s of [-1, 1]) for (let y = 0; y < 9; y++) for (let i = 0; i < 20; i++) o.add((i + y) % 2 ? 'foam' : plum, wedge, s * 4.35, 0.55 + y * 0.232, -8.3 + i * 0.232, 0, 0, s * PI / 2);
  for (const s of [-1, 1]) for (let i = 0; i < 26; i++) o.box('walnut', s * 4.36, 1.55, -3 + i * 0.24, 0.07, 3, 0.05, 0.008);
  // --- Desk: a 32-channel console, near-fields, far-fields and two screens --------
  o.box('walnut', 0, 0.36, -2.35, 4.2, 0.72, 0.9, 0.02);
  o.box('dark', 0, 0.83, -2.3, 4, 0.1, 1.05, 0.02, 0, 0.14);
  o.box('dark', 0, 1.02, -2.82, 4, 0.34, 0.1, 0.02, 0, -0.35);
  for (const s of [-1, 1]) o.box('walnut', s * 2.06, 0.82, -2.35, 0.09, 0.42, 1.2, 0.03);
  const slope = (z) => 0.885 - (z + 2.3) * 0.141;
  for (let i = 0; i < 32; i++) {
    const x = -1.86 + i * 0.12;
    o.box('screen', x, slope(-2.03), -2.03, 0.012, 0.012, 0.34, 0.001, 0, 0.14);
    o.box(i % 8 === 0 ? 'red' : 'enamel', x, slope(-2.03 + 0.11 * Math.sin(i * 2.3)) + 0.012, -2.03 + 0.11 * Math.sin(i * 2.3), 0.034, 0.02, 0.05, 0.006, 0, 0.14);
    for (let j = 0; j < 5; j++) o.turn(['chrome', 'gold', 'navy', 'red', 'enamel'][j], [[0, 0], [0.017, 0], [0.015, 0.02], [0, 0.021]], x, slope(-2.3 - j * 0.085) - 0.002, -2.3 - j * 0.085, 14);
    for (let j = 0; j < 2; j++) o.box((i * 5 + j * 3) % 7 < 2 ? 'green' : 'dark', x + (j ? 0.022 : -0.022), slope(-1.82), -1.82, 0.02, 0.012, 0.02, 0.003, 0, 0.14);
  }
  o.solid(-2.15, -2.95, 2.15, -1.72, 1.1);
  const pc = canvasMap(768, 384, () => {}), ink = pc.image.getContext('2d'), vu = canvasMap(1024, 96, () => {}), vi = vu.image.getContext('2d');
  const screenMat = new T.MeshBasicMaterial({ map: pc }), vuMat = new T.MeshBasicMaterial({ map: vu });
  screenMat.color.setScalar(1.5);
  vuMat.color.setScalar(1.8);
  const meters = new T.Mesh(new T.PlaneGeometry(3.86, 0.2), vuMat);
  o.place(meters, 0, 1.045, -2.762, 0, -0.35);
  for (const s of [-1, 1]) {
    o.box('dark', s * 0.52, 1.62, -2.86, 0.98, 0.55, 0.035, 0.012, -s * 0.12);
    o.rod('dark', s * 0.52, 1.22, -2.9, 0.02, 0.4);
    const face = new T.Mesh(new T.PlaneGeometry(0.93, 0.5), screenMat);
    o.place(face, s * 0.52 - s * 0.002, 1.62, -2.838, -s * 0.12);
    // Near-field monitors.
    const x = s * 1.5, ry = -s * 0.32;
    o.box('dark', x, 1.5, -2.86, 0.3, 0.46, 0.32, 0.02, ry);
    const c = Math.cos(ry), q = Math.sin(ry);
    for (const [y, r] of [[1.42, 0.1], [1.63, 0.042]]) {
      o.add('rubber', new T.TorusGeometry(r, 0.012, 10, 44), x + q * 0.163, y, -2.86 + c * 0.163, ry);
      o.add(r > 0.05 ? 'enamel' : 'gold', new T.SphereGeometry(r * 0.92, 36, 18, 0, PI * 2, 0, 0.75).rotateX(PI / 2).scale(1, 1, 0.5), x + q * 0.125, y, -2.86 + c * 0.125, ry);
    }
  }
  o.box('black', 0.2, 0.915, -1.62, 0.46, 0.025, 0.16, 0.008);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 14; i++) o.box('enamel', -0.005 + i * 0.031, 0.932, -1.675 + r * 0.035, 0.026, 0.01, 0.028, 0.004);
  // Chair, sofa, rack of outboard and gold records.
  const chair = o.piece((k) => {
    for (let i = 0; i < 5; i++) {
      k.box('chrome', Math.sin(i * 1.257) * 0.16, 0.07, Math.cos(i * 1.257) * 0.16, 0.04, 0.03, 0.32, 0.01, i * 1.257);
      k.ball('rubber', Math.sin(i * 1.257) * 0.31, 0.035, Math.cos(i * 1.257) * 0.31, 0.034, 0.034, 0.034);
    }
    k.rod('chrome', 0, 0.26, 0, 0.026, 0.36);
    k.box('hide', 0, 0.49, 0, 0.54, 0.11, 0.52, 0.05);
    k.box('hide', 0, 0.86, 0.25, 0.5, 0.66, 0.1, 0.045, 0, 0.14);
    for (const s of [-1, 1]) k.box('dark', s * 0.31, 0.68, 0.02, 0.06, 0.04, 0.3, 0.016);
  }, 0.5, 0, -0.95);
  chair.rotation.y = -0.5;
  armchair(o, -2.6, 2.7, PI, 'hide', 2.4);
  o.solid(-3.85, 2.2, -1.35, 3.3, 0.8);
  o.box('walnut', -2.6, 0.36, 1.25, 1.2, 0.05, 0.6, 0.016);
  for (const e of [-0.5, 0.5]) o.box('dark', -2.6 + e, 0.17, 1.25, 0.05, 0.34, 0.5, 0.01);
  o.solid(-3.2, 0.95, -2, 1.55, 0.4);
  o.box('dark', 3.95, 0.8, 0.4, 0.62, 1.6, 1.3, 0.016);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
    o.box(i % 3 ? 'dark' : 'steel', 3.63, 0.17 + i * 0.165, 0.4 + s * 0.31, 0.02, 0.15, 0.58, 0.005);
    for (let j = 0; j < 6; j++) o.add('chrome', new T.CylinderGeometry(0.018, 0.02, 0.025, 16).rotateZ(PI / 2), 3.61, 0.17 + i * 0.165, 0.4 + s * 0.31 - 0.22 + j * 0.07);
    o.box(i % 2 ? 'green' : 'red', 3.615, 0.2 + i * 0.165, 0.4 + s * 0.31 + 0.24, 0.008, 0.014, 0.014, 0);
  }
  o.solid(3.6, -0.3, 4.3, 1.1, 1.6);
  for (let i = 0; i < 4; i++) {
    const z = -1.9 + i * 1.05;
    o.box('dark', -4.3, 1.9, z, 0.035, 0.72, 0.58, 0.01);
    o.add('gold', new T.CylinderGeometry(0.2, 0.2, 0.012, 72).rotateZ(PI / 2), -4.27, 1.97, z);
    for (let r = 0; r < 7; r++) o.add('gold', new T.TorusGeometry(0.075 + r * 0.018, 0.0016, 6, 64).rotateY(PI / 2), -4.262, 1.97, z);
    o.add('dark', new T.CylinderGeometry(0.052, 0.052, 0.014, 32).rotateZ(PI / 2), -4.269, 1.97, z);
    o.place(sign(['RUULA', ['DEAD CITY', 'NO SIGNAL', 'LAST LIGHT', '665'][i]], { w: 0.4, h: 0.11, ink: '#d9b364', font: '400 52px Georgia' }), -4.276, 1.64, z, PI / 2);
  }
  plant(o, 3.9, 0, 2.9, 1.7, 3);
  o.place(sign('RUULA RECORDS', { w: 4.6, h: 0.62, lit: 3.2, ink: '#c98bff', font: '200 104px Inter,Helvetica,Arial', px: 1024 }), 0, 2.76, -3.37);
  o.place(sign('RUULA RECORDS', { w: 1.9, h: 0.26, lit: 2.4, ink: '#ff5c5c', font: '300 90px Helvetica,Arial', px: 1024 }), 0, 2.45, 6.87, PI);
  const onAir = o.place(sign('ON AIR', { w: 0.7, h: 0.22, lit: 2.6, ink: '#ff3b2e', back: '#170404', font: '600 110px Helvetica,Arial' }), 0, 2.52, 3.37, PI);
  onAir.visible = false;
  // --- Live room: drums, a grand mic and amplifiers --------------------------------
  const drum = (x, y, z, r, h, rx = 0, skin = 'enamel') => {
    o.add('gold', new T.CylinderGeometry(r, r, h, 56, 1, true), x, y, z, 0, rx);
    for (const e of [-1, 1]) {
      const g = new T.TorusGeometry(r + 0.006, 0.011, 10, 64).rotateX(PI / 2).translate(0, (e * h) / 2, 0);
      o.add('chrome', g, x, y, z, 0, rx);
      o.add(skin, new T.CircleGeometry(r, 56).rotateX((-e * PI) / 2).translate(0, e * (h / 2 - 0.006), 0), x, y, z, 0, rx);
    }
  };
  drum(1.8, 0.34, -6.9, 0.3, 0.42, PI / 2);
  drum(1.1, 0.66, -6.2, 0.18, 0.15, 0.12);
  drum(1.55, 0.92, -6.75, 0.15, 0.2, 0.3);
  drum(2.05, 0.92, -6.75, 0.16, 0.22, 0.3);
  drum(2.6, 0.46, -6.3, 0.21, 0.36);
  for (const [x, y, z, r, t] of [[0.75, 1.05, -6.6, 0.19, 0.1], [1, 1.42, -7.2, 0.24, 0.3], [2.75, 1.4, -7.1, 0.27, -0.25]]) {
    o.turn('gold', [[0, 0.035], [0.04, 0.03], [0.05, 0.016], [r, 0], [r, -0.003], [0, 0.01]], x, y, z, 72);
    o.rod('chrome', x, y / 2, z, 0.011, y);
    void t;
  }
  o.solid(0.7, -7.4, 2.9, -5.9, 1.2);
  o.rod('dark', -1.4, 0.8, -5.9, 0.014, 1.6);
  o.turn('dark', [[0, 0], [0.16, 0], [0.16, 0.02], [0, 0.04]], -1.4, 0, -5.9, 40);
  o.turn('chrome', [[0, 0], [0.028, 0], [0.03, 0.09], [0.03, 0.17], [0.02, 0.2], [0, 0.205]], -1.4, 1.58, -5.9, 36);
  o.add('dark', new T.TorusGeometry(0.085, 0.006, 10, 48), -1.4, 1.66, -5.78);
  o.solid(-1.55, -6.05, -1.25, -5.75, 1.7);
  for (const x of [-3.6, -2.6]) {
    o.box('black', x, 0.5, -8.1, 0.8, 1, 0.42, 0.02);
    o.box('foam', x, 0.42, -7.885, 0.72, 0.76, 0.01, 0.004);
    o.box('dark', x, 0.9, -7.885, 0.72, 0.12, 0.012, 0.004);
    for (let i = 0; i < 7; i++) o.add('gold', new T.CylinderGeometry(0.018, 0.02, 0.024, 14).rotateX(PI / 2), x - 0.27 + i * 0.09, 0.9, -7.87);
  }
  o.solid(-4.1, -8.4, -2.1, -7.85, 1);
  // Cables across the floor.
  for (let i = 0; i < 6; i++) o.pipe('rubber', [[-1.4, 0.03, -5.9], [-1 + i * 0.3, 0.012, -5 - i * 0.1], [0.6 - i * 0.4, 0.012, -4.4], [-2 + i * 0.7, 0.012, -3.75]], 0.008, 6, 40);

  // --- Lighting --------------------------------------------------------------------
  const work = [o.light(0, 2.7, -0.6, 0xffc48a, 22, 7), o.light(-3, 2.5, 1.9, 0xffb06c, 12, 5), o.light(0, 2.4, 5.4, 0xff7a5a, 12, 6), o.light(0, 2.6, -6.2, 0xff9c5c, 12, 7)];
  const stage = [o.light(-3.4, 2.7, -2.4, 0x9a4dff, 48, 8), o.light(3.4, 2.7, -2.4, 0x3aa0ff, 48, 8), o.light(0, 2.7, 2.2, 0xff2e88, 40, 8), o.light(0, 2.7, -6.4, 0x7a3cff, 50, 8)];
  const strips = [];
  for (const [x0, z0, x1, z1] of [[-4.38, -3.3, -4.38, 3.3], [4.38, -3.3, 4.38, 3.3], [-4.3, 3.36, -0.8, 3.36], [0.8, 3.36, 4.3, 3.36], [-4.3, -8.5, 4.3, -8.5]]) {
    const mat = new T.MeshBasicMaterial({ color: 0 }), mesh = new T.Mesh(new T.BoxGeometry(Math.max(0.03, x1 - x0), 0.035, Math.max(0.03, z1 - z0)), mat);
    o.place(mesh, (x0 + x1) / 2, 2.98, (z0 + z1) / 2);
    strips.push(mat);
  }
  o.finish();

  // --- Behaviour ------------------------------------------------------------------
  const tune = beat(w.sound), g = w.g, wave = Array.from({ length: 190 }, (_, i) => 0.16 + 0.84 * Math.abs(Math.sin(i * 0.41) * Math.sin(i * 0.083 + 1) * Math.cos(i * 1.7)));
  let state = 'quiet', round = 0, left = 0, rest = 0, clock = 0, drawn = 0, hue = 0, boot = 0;
  function paint(t, level) {
    ink.fillStyle = '#0a0b10';
    ink.fillRect(0, 0, 768, 384);
    ink.fillStyle = '#e8e6f0';
    ink.font = '300 24px Helvetica';
    if (boot < 0.02) return void (pc.needsUpdate = true);
    ink.globalAlpha = boot;
    ink.fillText('RUULA · DEAD CITY.wav', 20, 36);
    ink.fillText(tune.playing ? 'PLAYING' : 'STOPPED', 640, 36);
    const head = (t * 0.06) % 1;
    for (let row = 0; row < 6; row++) {
      ink.fillStyle = ['#8f5bff', '#3aa0ff', '#ff4f8f', '#ffb454', '#4fd6a0', '#c98bff'][row];
      for (let i = 0; i < 190; i++) {
        const on = (Math.floor(i / 12 + row * 1.7) * 7) % 5 > (row > 3 ? 2 : 0), h = on ? wave[(i * (row + 3)) % 190] * 21 * (tune.playing ? 0.7 + level[row % 3] * 0.7 : 0.8) : 0.6;
        ink.fillRect(20 + i * 3.84, 84 + row * 48 - h, 2.6, h * 2);
      }
    }
    ink.fillStyle = '#fff';
    if (tune.playing) ink.fillRect(20 + head * 730, 56, 2, 300);
    ink.globalAlpha = 1;
    pc.needsUpdate = true;
    vi.fillStyle = '#06070a';
    vi.fillRect(0, 0, 1024, 96);
    for (let i = 0; i < 32; i++) {
      const v = tune.playing ? clamp(level[i % 3] * (0.75 + 0.5 * Math.abs(Math.sin(t * 7 + i * 1.9))), 0, 1) : 0.05;
      for (let q = 0; q < 12; q++) {
        vi.fillStyle = q / 12 < v ? (q > 9 ? '#ff4538' : q > 7 ? '#ffc23e' : '#46e08a') : '#14181c';
        vi.fillRect(8 + i * 32, 86 - q * 7.4, 22, 5.4);
      }
    }
    vu.needsUpdate = true;
  }
  const count = () => w.horde.pool.filter((z) => z.active && z.hp > 0).length;
  // They come through the lobby door.
  function pour(n) {
    const kinds = ['medium', 'slow', 'woman', 'fast', 'green', 'scary', 'medium'];
    left = n;
    for (let i = 0; i < n; i++) w.later(i * 0.75, () => {
      if (state !== 'siege') return;
      left--;
      w.horde.lodge(w.p, [{ x: o.cx + (Math.random() - 0.5) * 1.6, z: o.cz + 5.2 + Math.random() * 1.2, kind: kinds[Math.floor(Math.random() * kinds.length)] }], { follows: true });
    });
  }
  function begin() {
    w.play({
      length: 11.2,
      update(t, dt, cam) {
        boot = ease(clamp((t - 1.3) / 0.8, 0, 1));
        if (w.crossed(t, dt, 0.1)) {
          w.sound.cue('cloth');
          tune.load();
        }
        for (const at of [1.2, 1.5, 1.75, 2.1, 2.6, 2.85]) if (w.crossed(t, dt, at)) w.sound.cue('tap');
        if (w.crossed(t, dt, 3.4)) {
          tune.play();
          onAir.visible = true;
          state = 'show';
        }
        // Lean in to the screen, sit back into the light, then the door.
        const lean = ease(clamp(t / 1.1, 0, 1)), sit = ease(clamp((t - 3.5) / 1.1, 0, 1)), snap = ease(clamp((t - 7.4) / 0.32, 0, 1));
        const eye = o.at(0.05, lerp(lerp(-0.6, -1.55, lean), -0.75, sit), lerp(1.56, lerp(1.38, 1.46, sit), lean)), look = o.at(lerp(0.3, 0, sit), -2.8, lerp(1.6, 1.75, sit));
        look.lerp(o.at(0, 3.4, 1.35), snap);
        // Pass through the side rather than through the head.
        look.x += Math.sin(snap * PI) * 2.4;
        cam.position.copy(eye);
        cam.up.set(0, 1, 0);
        cam.lookAt(look);
        const kick = tune.playing ? tune.levels(t)[0] : 0;
        cam.fov = lerp(66, 52, lean) + sit * 16 - kick * 1.2;
        cam.rotateZ(Math.sin(t * 2.2) * 0.008 * sit);
        w.reachFor(cam, o.at(0.2, -1.66, 0.94), t > 0.7 && t < 3.7 ? 0.7 + 0.3 * Math.abs(Math.sin(t * 7)) : 0);
        for (const at of [5.6, 6.3, 6.8]) if (w.crossed(t, dt, at)) w.sound.cue(at > 6.5 ? 'slam' : 'thud');
        if (w.crossed(t, dt, 7.5)) {
          w.sound.cue('slam');
          w.sound('scream', o.at(0, 3.8, 0));
          state = 'siege';
          round = 0;
          pour(WAVES[0]);
          w.horde.lodge(w.p, [-0.45, 0.35, 0].map((x, i) => ({ x: o.cx + x, z: o.cz + 4.1 + i * 0.7, kind: ['fast', 'woman', 'medium'][i] })), { follows: true });
        }
        if (t > 7.5) {
          g.shake = 0;
          w.horde.mourn(dt, o.at(0, 0.8));
        }
        w.stage(o.at(0, t > 7.4 ? 2.6 : -1.9, t > 7.4 ? 2 : 1.4), t > 7.4 ? 0xff5470 : 0xb9c8ff, t > 7.4 ? 26 : 5 * boot, 5);
      },
      done() {
        if (state !== 'siege') {
          boot = 1;
          onAir.visible = true;
          tune.play();
          state = 'siege';
          pour(WAVES[(round = 0)] + 3);
        }
        w.p.copy(o.at(0.05, -0.75));
        w.face(PI, 0);
        w.announce('They heard it', 'Hold the studio', 2.4);
      },
    });
  }
  o.spot('console', 0, -1.7, 1.7, 'Play the beat', begin, () => state === 'quiet');
  o.spot('replay', 0, -1.7, 1.7, () => (tune.playing ? 'Stop the beat' : 'Play the beat'), () => {
    tune.playing ? tune.stop() : tune.play();
    w.act('take');
  }, () => state === 'won');
  return {
    ...o,
    entry: { x: 0, z: 6, yaw: 0 },
    exit: { x: 0, z: 6.6, reach: 1 },
    get locked() {
      return state === 'siege' ? 'They’re still coming · Clear them first' : '';
    },
    tone: [0xd9c4ff, 0x4a3a52, 0.26],
    torch: 7,
    step: 'pad',
    hi: 3.1,
    update(dt, t) {
      clock += dt;
      hue += dt * 0.045;
      const live = tune.playing, level = tune.levels(clock);
      if ((drawn -= dt) <= 0) {
        drawn = 0.05;
        paint(clock, level);
      }
      if (state === 'quiet') boot = Math.max(boot, 0.35);
      work.forEach((l) => o.dim(l, live ? 0.16 : 1));
      stage.forEach((l, i) => {
        o.dim(l, live ? 0.25 + level[i % 3] * 1.35 : 0);
        l.color.setHSL((hue + i * 0.21 + (level[0] > 0.72 ? 0.08 : 0)) % 1, 0.85, 0.58);
      });
      strips.forEach((q, i) => q.color.setHSL((hue + i * 0.17) % 1, 0.9, 0.5).multiplyScalar(live ? 0.5 + level[i % 3] * 4.4 : 0.05));
      if (state !== 'siege' || g.mode === 'CUTSCENE') return;
      // The next wave follows a short breath after the last one falls.
      if (!left && !count()) {
        if ((rest += dt) < 2.4) return;
        rest = 0;
        if (++round < WAVES.length) {
          w.announce('Wave ' + (round + 1), '', 1.6);
          pour(WAVES[round]);
        } else {
          state = 'won';
          onAir.visible = false;
          g.coins += 3000;
          w.sound.cue('felled');
          w.announce('Platinum', '+3,000 coins', 3.4);
          w.say(w.acquire('LMG'));
        }
      }
    },
    leave: () => tune.stop(0.5),
    reset() {
      tune.stop(0.3);
      state = 'quiet';
      round = left = rest = boot = 0;
      onAir.visible = false;
    },
    get state() {
      return { state, round, left };
    },
  };
}
