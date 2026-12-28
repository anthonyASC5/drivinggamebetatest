import * as T from 'three';
import { lamp, plant } from '../systems/Suite.js';
import { ground, sign, tube } from './Kit.js';

// Floor 13. The lift only stops here if you press the button nobody labelled.
// Behind the servers is the room the game was made in.
const { clamp, smoothstep, lerp } = T.MathUtils;
const ease = (x) => smoothstep(x, 0, 1);
const PI = Math.PI;
export const CREDITS = ['DEAD CITY DRIVE', '', 'Created and directed by', 'RUULA', '', 'Music', 'RUULA Records', '', 'Code, models and shaders', 'RUULA with Claude', '', 'Scanned surfaces, furniture and rocks', 'Poly Haven (CC0)', '', 'Engine', 'three.js', '', 'Thank you for looking', 'behind the servers.', '', 'Beta V1.7'];
export function lab(w) {
  const o = ground(w, 940, 0, 3.3), g = w.g;
  // --- Shell -----------------------------------------------------------------------
  o.floor('tile', -8, -6, 8, 7);
  o.roof('enamel', -8, -6, 8, 7);
  o.wall('enamel', -8, -6, -8, 7);
  o.wall('enamel', 8, -6, 8, 7);
  o.wall('enamel', -8, 7, -1.1, 7);
  o.wall('enamel', 1.1, 7, 8, 7);
  o.wall('enamel', -1.1, 7, 1.1, 7, { h: 0.95, y: 2.35, solid: false });
  o.wall('enamel', -8, -6, 3.2, -6);
  o.wall('enamel', 5.2, -6, 8, -6);
  o.wall('enamel', 3.2, -6, 5.2, -6, { h: 1.1, y: 2.2, solid: false });
  for (const s of [-1, 1]) {
    o.box('navy', s * 7.88, 1.05, 0.5, 0.03, 0.16, 12.9, 0.004);
    for (let i = 0; i < 6; i++) o.box('chrome', s * 7.87, 1.6, -4.9 + i * 2.15, 0.02, 3.2, 0.03, 0.004);
  }
  for (let i = 0; i < 7; i++) o.box('chrome', -6.9 + i * 2.3, 3.28, 0.5, 0.04, 0.03, 13, 0.004);
  for (const [x, z] of [[-4.6, -3], [0, -3], [4.6, -3], [-4.6, 3], [0, 3], [4.6, 3]]) for (const e of [-0.12, 0.12]) tube(o, x, 3.2, z + e, 1.7, 'x', x === 0 && z < 0 ? 'enamel' : 'cold');
  o.place(sign('FLOOR 13', { w: 2.6, h: 0.5, ink: '#1d2c40', font: '700 130px Helvetica,Arial' }), 4.4, 2.5, 6.88, PI);
  o.place(sign(['MARINER BIOLOGICAL', 'AUTHORISED STAFF ONLY'], { w: 2.4, h: 0.46, ink: '#7c1410', font: '600 60px Helvetica,Arial' }), -4.4, 2.4, 6.88, PI);
  // --- Lift cabin -------------------------------------------------------------------
  o.floor('marble', -1.05, 7.1, 1.05, 9.2);
  o.roof('dark', -1.1, 7.1, 1.1, 9.2, 2.45);
  o.wall('walnut', -1.05, 7.1, -1.05, 9.2, { h: 2.45, thick: 0.1 });
  o.wall('walnut', 1.05, 7.1, 1.05, 9.2, { h: 2.45, thick: 0.1 });
  o.wall('walnut', -1.05, 9.2, 1.05, 9.2, { h: 2.45, thick: 0.1 });
  o.box('mirror', 0, 1.65, 9.14, 1.7, 1.2, 0.01, 0);
  for (const x of [-0.98, 0.98]) o.rod('brass', x, 0.95, 8.15, 0.016, 1.8, 'z');
  o.rod('brass', 0, 0.95, 9.1, 0.016, 1.8, 'x');
  o.box('brass', 0.9, 1.35, 7.35, 0.02, 0.62, 0.2, 0.006);
  for (let i = 0; i < 10; i++) o.add(i === 9 ? 'red' : 'warm', new T.CylinderGeometry(0.018, 0.018, 0.012, 20).rotateZ(PI / 2), 0.885, 1.12 + Math.floor(i / 2) * 0.09, 7.31 + (i % 2) * 0.08);
  const leaves = [-1, 1].map((s) => o.piece((k) => {
    k.box('chrome', 0, 1.17, 0, 1.08, 2.34, 0.05, 0.006);
    for (let i = 0; i < 5; i++) k.box('brass', 0, 0.3 + i * 0.45, 0.03, 0.8, 0.02, 0.01, 0.003);
  }, s * 0.54, 0, 7.05));
  const gate = o.solid(-1.1, 6.95, 1.1, 7.15);
  const dial = sign('7', { w: 0.34, h: 0.2, lit: 2.6, ink: '#ff5636', font: '600 200px Helvetica,Arial', px: 256 }), face = dial.material.map.image.getContext('2d');
  o.place(dial, 0, 2.3, 7.16, 0);
  let shown = '';
  function number(n) {
    if (n === shown) return;
    shown = n;
    face.clearRect(0, 0, 256, 151);
    face.fillStyle = '#ff5636';
    face.fillText(n, 128, 84);
    dial.material.map.needsUpdate = true;
  }
  // --- Specimen tanks along the left wall ---------------------------------------------
  const guests = [], tanks = [[-6.7, -4.6, 'green'], [-6.7, -2.2, 'scary'], [-6.7, 0.2, 'police'], [-6.7, 2.6, null], [-6.7, 5, 'woman']];
  const fluid = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec2 v;varying vec3 n,e;void main(){v=uv;n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);e=normalize(-q.xyz);gl_Position=projectionMatrix*q;}',
    fragmentShader: `varying vec2 v;varying vec3 n,e;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
      void main(){float rim=pow(1.-abs(dot(n,e)),2.2);vec2 c=vec2(v.x*26.,v.y*9.-t*.55);vec2 i=floor(c),f=fract(c)-.5;float b=h(i)>.86?smoothstep(.24,.12,length(f*vec2(1.,.5)-vec2(h(i+3.)-.5,0.)*.4)):0.;
      gl_FragColor=vec4(vec3(.08,.62,.2)*(.35+1.5*rim)+vec3(.5,1.4,.7)*b*.5,.3+.45*rim+b*.3);}`,
  });
  for (const [x, z, kind] of tanks) {
    for (const [y, h] of [[0, 0.42], [2.55, 0.72]]) o.turn('dark', [[0, 0], [0.74, 0], [0.74, h * 0.7], [0.66, h], [0, h]].map(([r, q]) => [r, q]), x, y, z, 64);
    for (const y of [0.44, 2.52]) o.add(kind ? 'green' : 'red', new T.TorusGeometry(0.665, 0.012, 10, 72), x, y, z, 0, PI / 2);
    for (let i = 0; i < 4; i++) o.rod('chrome', x + 0.7 * Math.cos(i * 1.57 + 0.78), 1.48, z + 0.7 * Math.sin(i * 1.57 + 0.78), 0.022, 2.1);
    o.pipe('rubber', [[x - 0.4, 2.9, z], [x - 0.8, 3.0, z + 0.3], [x - 1.2, 3.1, z + 0.5]], 0.05, 14, 20);
    o.box('screen', x + 0.72, 0.9, z, 0.05, 0.24, 0.36, 0.01);
    o.solid(x - 0.75, z - 0.75, x + 0.75, z + 0.75, 3);
    if (!kind) {
      // This one is out.
      for (let i = 0; i < 60; i++) o.box('glass', x + 1 + 1.1 * Math.sin(i * 7.7), 0.008, z + 0.9 * Math.sin(i * 3.1), 0.05 + 0.05 * Math.abs(Math.sin(i)), 0.006, 0.04, 0.001, i);
      continue;
    }
    const glass = new T.Mesh(new T.CylinderGeometry(0.62, 0.62, 2.1, 72, 1, true), fluid);
    o.place(glass, x, 1.48, z);
    const body = w.make(kind);
    body.root.position.set(x, 0.62, z);
    body.root.rotation.y = -PI / 2;
    body.play('idle', 0.4);
    o.root.add(body.root);
    guests.push(body);
  }
  // --- Benches, an operating table and a fume hood -------------------------------------
  const bench = (x, z, len) => {
    o.box('enamel', x, 0.43, z, 0.86, 0.86, len, 0.012);
    o.box('black', x, 0.89, z, 0.96, 0.045, len + 0.1, 0.01);
    for (let i = 0; i < Math.floor(len / 0.6); i++) for (const s of [-1, 1]) {
      o.box('navy', x + s * 0.436, 0.44, z - len / 2 + 0.32 + i * 0.6, 0.012, 0.74, 0.54, 0.006);
      o.box('chrome', x + s * 0.448, 0.7, z - len / 2 + 0.32 + i * 0.6, 0.016, 0.014, 0.2, 0.005);
    }
    for (let i = 0; i < len * 4; i++) {
      const px = x + 0.3 * Math.sin(i * 5.3), pz = z - len / 2 + 0.2 + (i * (len - 0.4)) / (len * 4), q = i % 4;
      if (q === 0) o.turn('glass', [[0, 0], [0.06, 0], [0.062, 0.01], [0.022, 0.12], [0.02, 0.17], [0.026, 0.18]], px, 0.915, pz, 36);
      else if (q === 1) o.turn('glass', [[0, 0], [0.035, 0], [0.037, 0.11], [0.034, 0.11], [0.032, 0.008]], px, 0.915, pz, 32);
      else if (q === 2) for (let j = 0; j < 5; j++) o.turn(j % 2 ? 'green' : 'glass', [[0, 0], [0.007, 0.004], [0.008, 0.1], [0, 0.1]], px, 0.93, pz + j * 0.024, 12);
      else o.box('paper', px, 0.915, pz, 0.21, 0.004, 0.29, 0, i);
    }
    o.solid(x - 0.45, z - len / 2, x + 0.45, z + len / 2, 0.95);
  };
  bench(-2.6, -2.6, 3.6);
  bench(-2.6, 3, 2.8);
  bench(5.8, 3.6, 3.2);
  // Microscope.
  o.box('enamel', -2.6, 0.94, -1.2, 0.18, 0.04, 0.24, 0.01);
  o.pipe('enamel', [[-2.6, 0.95, -1.1], [-2.6, 1.15, -1.08], [-2.6, 1.28, -1.16]], 0.022, 12, 24);
  o.add('dark', new T.CylinderGeometry(0.022, 0.026, 0.18, 24).rotateX(0.5), -2.6, 1.28, -1.2);
  o.box('steel', 1.2, 0.84, 0.4, 0.8, 0.05, 2.1, 0.02);
  o.box('steel', 1.2, 0.42, 0.4, 0.34, 0.8, 0.5, 0.03);
  o.box('sheet', 1.2, 0.93, 0.4, 0.62, 0.16, 1.7, 0.07);
  for (const s of [-1, 1]) for (const z of [-0.35, 0.9]) o.box('hide', 1.2 + s * 0.38, 0.88, z, 0.05, 0.04, 0.12, 0.01);
  o.solid(0.8, -0.65, 1.6, 1.45, 1);
  o.rod('steel', 1.2, 2.9, 0.4, 0.03, 0.8);
  o.pipe('steel', [[1.2, 2.55, 0.4], [1.6, 2.4, 0.4], [1.5, 2.15, 0.4]], 0.02, 12, 24);
  o.turn('enamel', [[0, 0.1], [0.2, 0.09], [0.34, 0], [0.32, 0], [0, 0.02]], 1.4, 2.05, 0.4, 56);
  o.turn('cold', [[0, 0], [0.26, 0.005], [0, 0.01]], 1.4, 2.045, 0.4, 40);
  for (let i = 0; i < 50; i++) o.box('red', 1.2 + 0.7 * Math.sin(i * 2.9), 0.004, 0.5 + 1.2 * Math.sin(i * 1.3), 0.03 + 0.09 * Math.abs(Math.sin(i * 5)), 0.003, 0.04 + 0.05 * Math.abs(Math.cos(i)), 0, i);
  // Holding cell with a broken lock.
  for (let i = 0; i < 15; i++) o.rod('steel', 4.4 + i * 0.25, 1.6, -2.2, 0.018, 3.2);
  for (let i = 0; i < 6; i++) o.rod('steel', 4.4, 1.6, -5.8 + i * 0.25, 0.018, 3.2);
  for (const y of [0.1, 1.6, 3.1]) o.rod('steel', 6.15, y, -2.2, 0.024, 3.5, 'x');
  o.solid(5.4, -2.3, 8, -2.1);
  // Whiteboard with the only note that matters.
  o.box('chrome', -2.4, 1.7, -5.87, 3.1, 1.36, 0.03, 0.012);
  o.box('enamel', -2.4, 1.7, -5.855, 3.0, 1.26, 0.02, 0.004);
  o.place(sign(['SUBJECT 7 RESPONDS TO MUSIC', 'the stone under the city is NOT a stone', 'it pulls. everything pulls towards it.', 'do NOT send anyone else down the drain on 5th'], { w: 2.9, h: 1.1, ink: '#23406e', font: '500 38px "Bradley Hand",Georgia', px: 1024 }), -2.4, 1.7, -5.84);
  // --- Server racks: the second from the left swings out --------------------------------
  const rack = (k, x, z) => {
    k.box('black', x, 1.05, z, 0.96, 2.1, 0.7, 0.012);
    for (let i = 0; i < 16; i++) {
      k.box('dark', x, 0.18 + i * 0.12, z + 0.352, 0.86, 0.1, 0.012, 0.004);
      for (let j = 0; j < 5; j++) if ((i * 3 + j * 5) % 4) k.box((i + j) % 5 ? 'green' : 'cyan', x - 0.36 + j * 0.05, 0.18 + i * 0.12, z + 0.36, 0.014, 0.014, 0.004, 0);
      for (let j = 0; j < 9; j++) k.box('black', x + 0.02 + j * 0.044, 0.18 + i * 0.12, z + 0.36, 0.03, 0.055, 0.004, 0.001);
    }
  };
  rack(o, 2.6, -5.5);
  rack(o, 6.9, -5.5);
  o.solid(2.1, -5.9, 3.1, -5.1, 2.1);
  const secret = o.piece((k) => {
    rack(k, 0.5, 0);
    rack(k, 1.5, 0);
  }, 3.2, 0, -5.55);
  const block = o.solid(3.2, -6.1, 5.2, -5.2, 2.2);
  const button = o.piece((k) => {
    k.box('red', 0, 0, 0, 0.03, 0.03, 0.01, 0.003);
    k.box('black', 0, 0, -0.006, 0.06, 0.06, 0.008, 0.003);
  }, 2.98, 1.3, -5.13);
  // --- The developer room -------------------------------------------------------------
  const W = [1.6, -11.4, 7.6, -6.1];
  o.floor('planks', ...W);
  o.roof('plaster', ...W, 2.9);
  o.wall('plaster', 1.6, -11.4, 7.6, -11.4, { h: 2.9 });
  o.wall('plaster', 1.6, -11.4, 1.6, -6.1, { h: 2.9 });
  o.wall('plaster', 7.6, -11.4, 7.6, -6.1, { h: 2.9 });
  for (const [a, b] of [[1.6, 3.2], [5.2, 7.6]]) o.box('plaster', (a + b) / 2, 1.45, -6.13, b - a, 2.9, 0.06, 0);
  o.box('runner', 4.6, 0.012, -8.8, 3.4, 0.02, 2.6, 0.004);
  o.box('walnut', 4.6, 0.72, -10.7, 2.6, 0.05, 0.9, 0.016);
  for (const s of [-1, 1]) for (const z of [-11.05, -10.35]) o.rod('dark', 4.6 + s * 1.2, 0.35, z, 0.02, 0.7);
  o.solid(3.3, -11.2, 5.9, -10.2, 0.8);
  for (const s of [-1, 1]) {
    o.box('dark', 4.6 + s * 0.5, 1.12, -10.9, 0.94, 0.55, 0.03, 0.01, -s * 0.14);
    o.rod('dark', 4.6 + s * 0.5, 0.82, -10.93, 0.018, 0.2);
  }
  o.box('black', 4.6, 0.76, -10.45, 0.44, 0.024, 0.15, 0.008);
  o.turn('ceramic', [[0, 0], [0.036, 0], [0.04, 0.09], [0.036, 0.09], [0.033, 0.01], [0, 0.01]], 5.4, 0.745, -10.5, 36);
  lamp(o, 3.5, 0.745, -10.85, 0.42);
  plant(o, 7.1, 0, -10.9, 1.6, 6);
  o.box('hide', 4.6, 0.46, -9.6, 0.52, 0.1, 0.5, 0.04);
  o.box('hide', 4.6, 0.82, -9.36, 0.48, 0.6, 0.08, 0.035);
  o.rod('chrome', 4.6, 0.22, -9.6, 0.026, 0.42);
  // Concept art, framed. Loaded the first time the lab is built.
  const loader = new T.TextureLoader();
  const frames = [[1.72, -7.3, PI / 2], [1.72, -8.8, PI / 2], [1.72, -10.3, PI / 2], [7.48, -7.3, -PI / 2], [7.48, -8.8, -PI / 2], [7.48, -10.2, -PI / 2]];
  const titles = ['Fifth Avenue, rain', 'Hollow Park', 'Malgrath', 'The Mariner, lobby', 'Garage', 'What fell'];
  frames.forEach(([x, z, ry], i) => {
    const s = Math.sign(Math.sin(ry)), map = loader.load('assets/art/' + (i + 1) + '.jpg');
    map.colorSpace = T.SRGBColorSpace;
    const mat = new T.MeshStandardMaterial({ map, roughness: 0.7, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 });
    mat.userData.surface = 'plaster';
    o.box('black', x, 1.65, z, 0.03, 0.78, 1.32, 0.008);
    o.box('paper', x + s * 0.012, 1.65, z, 0.014, 0.72, 1.26, 0.002);
    o.place(new T.Mesh(new T.PlaneGeometry(1.1, 0.62), mat), x + s * 0.022, 1.66, z, ry);
    o.place(sign(titles[i], { w: 0.6, h: 0.07, ink: '#26282c', font: 'italic 400 44px Georgia' }), x + s * 0.02, 1.2, z, ry);
  });
  o.place(sign('DEVELOPER ROOM', { w: 2.6, h: 0.3, lit: 2.2, ink: '#fff', font: '200 84px Helvetica,Arial', px: 1024 }), 4.6, 2.55, -11.28);
  // Credits roll on the left screen; the right one shows a wireframe skull of code.
  const roll = sign([''], { w: 0.88, h: 0.5, lit: 1.4, back: '#06070a', px: 704 }), rc = roll.material.map.image.getContext('2d');
  o.place(roll, 4.1, 1.12, -10.882, 0.14);
  const code = sign(['// ruula.js', 'while (city.dead) {', '  drive();', '  shoot();', '  makeBeats();', '}'], { w: 0.88, h: 0.5, lit: 1.2, ink: '#8fd6a8', back: '#06070a', font: '400 58px Menlo,monospace', px: 704 });
  o.place(code, 5.1, 1.12, -10.882, -0.14);

  const lights = [o.light(-4.6, 2.9, -2.6, 0xdcebff, 20, 7), o.light(4.4, 2.9, 2.8, 0xdcebff, 22, 7), o.light(-4.6, 2.9, 3.4, 0xdcebff, 18, 7)];
  const op = o.light(1.4, 1.95, 0.4, 0xeef4ff, 16, 5);
  for (const [x, z, kind] of tanks) if (kind) o.light(x + 1.0, 1.4, z, 0x4dff8a, 7, 4.5);
  const cab = o.light(0, 2.2, 8.2, 0xffdba8, 9, 4);
  o.light(4.6, 2.5, -8.6, 0xffd9a8, 20, 7);
  o.light(4.6, 1.4, -10.2, 0x9cc4ff, 4, 3);
  o.finish();

  let doors = 0, want = 0, slid = 0, open = false, read = false, looted = false, clock = 0;
  const set = () => leaves.forEach((q, i) => (q.position.x = (i ? 1 : -1) * (0.54 + 0.98 * ease(doors))));
  set();
  o.spot('note', -2.4, -5.3, 1.5, 'Read the whiteboard', () => {
    read = true;
    w.say('“The stone under the city is not a stone.”');
  }, () => !read);
  o.spot('loot', 5.8, 1.7, 1.4, 'Take field kit', () => {
    looted = true;
    w.act('take');
    g.armor = 75;
    g.meds = Math.min(3, g.meds + 1);
    const line = w.acquire('P90', { build: { optic: 2, muzzle: 3, magazine: 2, grip: 1, stock: 0, finish: '#dfe5e8' } });
    w.say(line + ' · Armor +75');
  }, () => !looted);
  o.spot('rack', 2.98, -5, 1.35, 'Press the hidden switch', () => {
    open = true;
    w.act('take');
    w.sound.cue('locked');
    w.later(0.5, () => w.sound.cue('creak'));
  }, () => !open);
  let paid = false;
  o.spot('credits', 4.6, -9.9, 1.7, 'Sit at the desk', () => {
    if (!paid) g.coins += 1337;
    w.say(paid ? 'Thanks for playing.' : 'Thanks for playing · +1,337 coins');
    paid = true;
    w.sound.cue('keys');
  });
  const add = (x, z, kind) => ({ x: o.cx + x, z: o.cz + z, kind });
  let residents = [];
  const fresh = () => (residents = [add(-3.9, 0.6, 'green'), add(2.9, 3.6, 'police'), add(-5, -4.6, 'green'), add(6.4, -3.8, 'scary'), add(3.4, -2.8, 'medium'), add(-0.4, -4.6, 'police'), add(6.9, 1, 'slow')]);
  fresh();
  return {
    ...o,
    entry: { x: 0, z: 8.3, yaw: 0 },
    exit: { x: 0, z: 8.8, reach: 0.95 },
    exitTitle: 'Take the lift back',
    get residents() {
      return residents;
    },
    tone: [0xdce8f2, 0x5a6a70, 0.3],
    torch: 12,
    step: 'tap_',
    hi: 3.3,
    // The ride: a floor counter, a shudder, and a door that should not be there.
    arrive() {
      doors = want = 0;
      set();
      gate.disabled = false;
      const from = 5;
      w.play({
        length: 8.6,
        update(t, dt, cam) {
          const rise = ease(clamp((t - 0.8) / 5, 0, 1)), n = Math.min(13, Math.floor(lerp(from, 14, rise)));
          number(t > 6 ? '13' : String(n));
          if (w.crossed(t, dt, 0.3)) w.sound.cue('slam');
          for (let i = 0; i < 8; i++) if (w.crossed(t, dt, 1 + i * 0.6)) w.sound.cue('tap');
          if (w.crossed(t, dt, 5.9)) w.sound.cue('thud');
          if (w.crossed(t, dt, 6.6)) w.sound.cue('creak');
          want = t > 6.6 ? 1 : 0;
          const shake = t > 0.6 && t < 5.9 ? 0.006 : 0, up = 1 - ease(clamp((t - 6.1) / 0.8, 0, 1));
          cam.position.copy(o.at(0, 8.4, 1.58));
          cam.position.y += Math.sin(t * 61) * shake + (w.crossed(t, dt, 5.9) ? 0.02 : 0);
          cam.up.set(0, 1, 0);
          cam.lookAt(o.at(Math.sin(t * 0.7) * 0.1, 6, lerp(1.5, 2.5, up)));
          cam.fov = 68;
          o.dim(cab, 0.7 + 0.3 * Math.abs(Math.sin(t * 13)) * (Math.random() < 0.96 ? 1 : 0.1));
          w.stage(o.at(0, 8, 2.2), 0xffdba8, 3, 4);
        },
        done() {
          want = 1;
          number('13');
          w.p.copy(o.at(0, 8.3));
          w.face(0, -0.02);
          w.say('There is no thirteenth floor.');
        },
      });
    },
    update(dt, t, camera) {
      clock += dt;
      fluid.uniforms.t.value = t;
      if (doors !== want) {
        doors += clamp(want - doors, -dt * 0.9, dt * 0.9);
        set();
        gate.disabled = doors > 0.6;
      }
      for (const [i, b] of guests.entries()) {
        if (camera.position.distanceToSquared(b.root.position.clone().applyMatrix4(o.root.matrixWorld)) > 100) continue;
        b.detail(0);
        b.play('idle', dt * 0.4);
        b.watch(camera.position, dt, 7, 1);
        b.root.position.y = 0.62 + 0.04 * Math.sin(t * 0.7 + i);
      }
      const bad = Math.sin(t * 2.1) * Math.sin(t * 7.3) > 0.72;
      o.dim(lights[1], bad ? 0.15 : 1);
      o.dim(op, 0.9 + 0.1 * Math.sin(t * 30));
      o.dim(cab, 1);
      if (open && slid < 1) {
        slid = Math.min(1, slid + dt * 0.6);
        secret.position.z = -5.55 + 0.75 * ease(Math.min(1, slid * 2.5));
        secret.position.x = 3.2 + 2.05 * ease(clamp((slid - 0.35) / 0.65, 0, 1));
        block.disabled = slid > 0.8;
      }
      if (open) {
        rc.fillStyle = '#06070a';
        rc.fillRect(0, 0, 704, 400);
        rc.textAlign = 'center';
        CREDITS.forEach((line, i) => {
          const y = 420 + i * 44 - ((clock * 34) % (420 + CREDITS.length * 44));
          if (y < -30 || y > 430) return;
          rc.fillStyle = i === 0 || line === 'RUULA' ? '#fff' : '#a9b0b8';
          rc.font = (i === 0 ? '300 44px' : line === 'RUULA' ? '300 40px' : '300 27px') + ' Helvetica,Arial';
          rc.fillText(line, 352, y);
        });
        roll.material.map.needsUpdate = true;
      }
    },
    reset() {
      open = read = looted = paid = false;
      slid = 0;
      secret.position.set(3.2, 0, -5.55);
      block.disabled = false;
      fresh();
    },
    button,
  };
}
