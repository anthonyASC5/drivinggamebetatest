import * as T from 'three';
import { armchair, art, lamp, picture, plant } from '../systems/Suite.js';
import { crate, ground, shelf, sign, tube, tyre } from './Kit.js';

// The Billionaire's Bunker: a turntable garage, a store room and an apartment
// that never heard about the end of the world. The gold Huracán waits on stands
// until its four wheels and its keys are found.
const { clamp, lerp, smoothstep } = T.MathUtils;
const ease = (x) => smoothstep(x, 0, 1);
export function bunker(w) {
  const o = ground(w, 640, 0, 3.6), { m } = o;
  // --- Garage, 16 by 12 ---------------------------------------------------------
  o.floor('smooth', -8, -6, 8, 6);
  o.roof('smooth', -8, -6, 8, 6);
  o.wall('smooth', -8, 6, -1, 6);
  o.wall('smooth', 1, 6, 8, 6);
  o.wall('smooth', -8, -6, -8, 6);
  o.wall('smooth', 8, -6, 8, -2.2);
  o.wall('smooth', 8, -0.8, 8, 6);
  o.wall('smooth', -8, -6, -2.4, -6);
  o.wall('smooth', 2.4, -6, 8, -6);
  // Way in, behind a blast door.
  o.wall('dark', -1, 7.4, 1, 7.4, { h: 2.6 });
  for (const s of [-1, 1]) o.wall('smooth', s, 6, s, 7.4, { h: 2.6 });
  o.floor('tread', -1, 6, 1, 7.4);
  // The shaft you climb down, open through the ceiling to the lid in the alley.
  for (const [a, b, c, d] of [[-1, 6, 1, 6.45], [-1, 6.45, -0.5, 7.4], [0.5, 6.45, 1, 7.4]]) o.roof('dark', a, b, c, d, 2.5);
  for (const s of [-1, 1]) o.box('cast', s * 0.55, 3.8, 6.95, 0.1, 2.6, 1, 0);
  o.box('cast', 0, 3.8, 6.42, 1.2, 2.6, 0.1, 0);
  o.box('cast', 0, 3.8, 7.45, 1.2, 2.6, 0.1, 0);
  o.turn('dark', [[0, 0], [0.62, 0], [0.62, 0.1], [0, 0.1]], 0, 5.05, 6.95, 48);
  o.box('hazard', 0, 2.62, 6, 2.2, 0.14, 0.26, 0.02);
  for (const s of [-1, 1]) o.rod('steel', s * 0.23, 2.5, 7.2, 0.024, 4.9);
  for (let i = 0; i < 16; i++) o.rod('steel', 0, 0.3 + i * 0.3, 7.2, 0.016, 0.46, 'x');
  for (const y of [0.6, 2.2, 3.6]) for (const s of [-1, 1]) o.rod('steel', s * 0.23, y, 7.29, 0.014, 0.18, 'z');
  // Lit turntable, coffered ceiling with a ring of light, and wall fins.
  o.turn('dark', [[0, 0], [3.05, 0], [3.05, 0.05], [2.95, 0.07], [0, 0.07]], 0, 0, 0, 96);
  o.add('warm', new T.TorusGeometry(3.12, 0.022, 8, 128), 0, 0.03, 0, 0, Math.PI / 2);
  for (const r of [2.2, 3.4]) o.add('cold', new T.TorusGeometry(r, 0.03, 8, 128), 0, 3.42, 0, 0, Math.PI / 2);
  o.turn('dark', [[2.05, 0.08], [3.6, 0.08], [3.6, 0], [2.05, 0]], 0, 3.45, 0, 96);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
    if (s > 0 && i > 1 && i < 4) continue;
    o.box('walnut', s * 7.82, 1.8, -5 + i * 1.24, 0.12, 3.5, 0.09, 0.01);
  }
  for (const s of [-1, 1]) o.box('warm', s * 7.86, 3.2, s > 0 ? 2.6 : 0, 0.02, 0.03, s > 0 ? 6.2 : 11, 0);
  // Tool wall and a workbench along the left.
  o.box('dark', -7.45, 0.45, 2.6, 0.7, 0.9, 3.4, 0.02);
  o.box('steel', -7.45, 0.92, 2.6, 0.76, 0.04, 3.5, 0.008);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
    o.box('gold', -7.09, 0.16 + j * 0.2, 1.24 + i * 0.68, 0.012, 0.012, 0.4, 0.004);
    o.box('dark', -7.1, 0.16 + j * 0.2, 1.24 + i * 0.68, 0.02, 0.18, 0.62, 0.006);
  }
  o.box('peg', -7.88, 1.7, 2.6, 0.03, 1.3, 3.4, 0);
  for (let i = 0; i < 12; i++) {
    const z = 1.1 + i * 0.27, l = 0.2 + (i % 4) * 0.07;
    o.rod(i % 3 ? 'chrome' : 'red', -7.83, 1.9 - l / 2, z, 0.011, l, 'y', 14);
    o.add('chrome', new T.TorusGeometry(0.022, 0.008, 8, 20, 4.8), -7.83, 1.92, z, Math.PI / 2);
  }
  o.solid(-7.85, 0.85, -7.05, 4.35, 1);
  // Second plinth: a glass case with a helmet and trophies.
  o.box('walnut', 5.9, 0.5, 4.8, 1.7, 1, 0.7, 0.02);
  o.box('glass', 5.9, 1.4, 4.8, 1.64, 0.8, 0.64, 0);
  o.ball('gold', 5.45, 1.2, 4.8, 0.17, 0.19, 0.2);
  o.ball('screen', 5.45, 1.2, 4.68, 0.13, 0.07, 0.1);
  for (const x of [5.95, 6.35]) o.turn('gold', [[0, 0], [0.08, 0], [0.08, 0.03], [0.02, 0.06], [0.02, 0.16], [0.09, 0.24], [0.11, 0.4], [0.1, 0.4], [0.08, 0.25], [0, 0.18]], x, 1.01, 4.8, 40);
  o.solid(5, 4.4, 6.8, 5.2, 1.9);
  // --- Store room to the east -----------------------------------------------------
  o.floor('cast', 8, -5, 13, 1.6);
  o.roof('cast', 8, -5, 13, 1.6, 2.9);
  o.wall('smooth', 8, -5, 13, -5, { h: 2.9 });
  o.wall('smooth', 8, 1.6, 13, 1.6, { h: 2.9 });
  o.wall('smooth', 13, -5, 13, 1.6, { h: 2.9 });
  o.box('dark', 8, 3.25, -1.5, 0.24, 0.8, 1.5, 0.01);
  tube(o, 10.5, 2.82, -1.7, 2.6);
  for (const [x, z, ry, wide] of [[10, -4.65, 0, 3], [12.65, -2, Math.PI / 2, 3.2]]) {
    const spot = shelf(o, x, z, ry, wide);
    for (let t = 0; t < 3; t++) for (let i = 0; i < 7; i++) {
      const [a, b, c] = spot(t, -wide / 2 + 0.25 + (i * (wide - 0.5)) / 6);
      if ((t + i) % 3 === 0) o.box('olive', a, b + 0.13, c, 0.26, 0.26, 0.3, 0.02, ry);
      else if ((t + i) % 3 === 1) for (const e of [-0.08, 0.08]) o.turn('chrome', [[0, 0], [0.05, 0], [0.053, 0.01], [0.05, 0.02], [0.05, 0.12], [0.053, 0.13], [0, 0.13]], a + e * Math.cos(ry), b, c - e * Math.sin(ry), 24);
      else o.turn('glass', [[0, 0], [0.09, 0], [0.09, 0.2], [0.035, 0.26], [0.035, 0.3], [0, 0.3]], a, b, c, 28);
    }
    o.solid(x - (ry ? 0.3 : wide / 2), z - (ry ? wide / 2 : 0.3), x + (ry ? 0.3 : wide / 2), z + (ry ? wide / 2 : 0.3), 2);
  }
  crate(o, 9, 0, 1.1, 0.7, 0.2);
  crate(o, 9.1, 0.7, 1.12, 0.5, 0.6);
  o.solid(8.6, 0.7, 9.45, 1.5, 1.2);
  // The spare wheels, stacked where you can lift them.
  const wheels = o.piece((k) => {
    for (let i = 0; i < 4; i++) tyre({ ...k, m }, (i % 2) * 0.03, 0.14 + i * 0.285, 0);
  }, 11.4, 0, 0.9);
  // --- Apartment to the north -------------------------------------------------------
  o.floor('planks', -7, -15, 7, -6.1);
  o.roof('cream', -7, -15, 7, -6.1, 3.2);
  o.wall('silk', -7, -15, 7, -15, { h: 3.2 });
  o.wall('silk', -7, -15, -7, -6, { h: 3.2 });
  o.wall('silk', 7, -15, 7, -6, { h: 3.2 });
  o.box('walnut', 0, 3.1, -6, 4.8, 1, 0.24, 0.01);
  for (const s of [-1, 1]) {
    o.box('silk', s * 4.7, 1.6, -6.13, 4.6, 3.2, 0.06, 0);
    o.box('walnut', s * 2.4, 1.3, -6, 0.16, 2.6, 0.34, 0.012);
  }
  o.box('runner', -2.6, 0.012, -11.4, 5, 0.02, 4, 0.004);
  armchair(o, -2.6, -13.2, 0, 'hide', 2.6);
  armchair(o, -5.2, -11.3, Math.PI / 2, 'teal', 0.9);
  armchair(o, 0.1, -11.2, -Math.PI / 2, 'teal', 0.9);
  o.solid(-4, -13.8, -1.2, -12.7, 0.9);
  o.solid(-5.7, -11.8, -4.7, -10.8, 0.9);
  o.solid(-0.4, -11.7, 0.6, -10.7, 0.9);
  o.box('marble', -2.6, 0.4, -11.2, 1.3, 0.05, 0.7, 0.02);
  for (const [a, b] of [[-0.55, -0.26], [0.55, -0.26], [-0.55, 0.26], [0.55, 0.26]]) o.rod('gold', -2.6 + a, 0.19, -11.2 + b, 0.018, 0.38);
  o.solid(-3.25, -11.55, -1.95, -10.85, 0.5);
  // A fire that is only a screen, under a painting.
  o.box('marble', -2.6, 1.05, -14.8, 3, 2.1, 0.24, 0.02);
  o.box('screen', -2.6, 0.75, -14.67, 1.7, 0.6, 0.03, 0.01);
  picture(o, -2.6, 2.55, -14.86, 0, 1.5, 0.75, art(77));
  // Bed, wardrobe and a bar.
  o.box('walnut', 5, 0.25, -12.9, 2.2, 0.3, 2.3, 0.03);
  o.box('sheet', 5, 0.52, -12.8, 2.05, 0.28, 2.1, 0.1);
  o.box('velvet', 5, 0.6, -12.2, 2.12, 0.2, 1.1, 0.09);
  for (const e of [-0.5, 0.5]) o.box('linen', 5 + e, 0.74, -13.6, 0.8, 0.18, 0.46, 0.08);
  o.box('hide', 5, 0.95, -14.05, 2.3, 1.2, 0.14, 0.04);
  o.solid(3.9, -14.1, 6.1, -11.7, 0.8);
  for (const s of [-1, 1]) {
    o.box('walnut', 5 + s * 1.5, 0.28, -13.9, 0.5, 0.56, 0.42, 0.02);
    lamp(o, 5 + s * 1.5, 0.57, -13.9, 0.46);
  }
  o.box('walnut', 5.9, 0.52, -8, 0.7, 1.04, 2.8, 0.02);
  o.box('marble', 5.9, 1.07, -8, 0.86, 0.06, 3, 0.02);
  for (let i = 0; i < 14; i++) o.turn(['glass', 'gold', 'teal', 'red'][i % 4], [[0, 0], [0.038, 0], [0.04, 0.02], [0.04, 0.17], [0.014, 0.22], [0.014, 0.3], [0, 0.3]], 6.72, 1.5 + (i % 2) * 0.45, -9.2 + Math.floor(i / 2) * 0.4, 24);
  for (const y of [1.48, 1.93]) o.box('walnut', 6.74, y, -8, 0.22, 0.035, 3, 0.01);
  for (const z of [-8.8, -8, -7.2]) {
    o.turn('gold', [[0, 0], [0.19, 0], [0.19, 0.02], [0.025, 0.05], [0.025, 0.66], [0, 0.66]], 5.05, 0, z, 36);
    o.turn('hide', [[0, 0.64], [0.2, 0.64], [0.215, 0.69], [0.2, 0.74], [0, 0.75]], 5.05, 0, z, 40);
  }
  o.solid(4.85, -9.5, 6.4, -6.5, 1.1);
  plant(o, -6.4, 0, -14.4, 1.9, 2);
  plant(o, 2.9, 0, -14.4, 1.7, 5);
  plant(o, -6.4, 0, -6.8, 1.5, 9);
  lamp(o, -4.5, 0, -14, 1.6);
  picture(o, -6.88, 1.8, -8.7, Math.PI / 2, 1.5, 1, art(91));
  o.place(sign('It was always going to end. I planned for it.', { w: 2.4, h: 0.16, ink: '#c9b27c', font: 'italic 300 34px Georgia', px: 768 }), 0, 2.86, -6.14, Math.PI);
  // A dish on the coffee table, where the keys used to live.
  o.turn('ceramic', [[0, 0], [0.09, 0], [0.13, 0.03], [0.125, 0.032], [0.08, 0.008], [0, 0.008]], -2.35, 0.428, -11.1, 44);
  // Shutter at the back of the garage: this is the way out for a car.
  o.box('dark', -8.0, 1.5, -3.6, 0.3, 3, 3.6, 0.01);
  for (let i = 0; i < 14; i++) o.box('steel', -7.82, 0.12 + i * 0.21, -3.6, 0.05, 0.19, 3.4, 0.02);
  o.place(sign('EXIT RAMP', { w: 1.6, h: 0.24, lit: 1.4, ink: '#ffcf86' }), -7.78, 3.2, -3.6, Math.PI / 2);

  o.light(0, 3.1, 0, 0xe8f1ff, 85, 12);
  o.light(-5.6, 2.8, 2.6, 0xffe0b8, 48, 9);
  o.light(5.6, 2.8, 2.6, 0xffe0b8, 46, 9);
  o.light(-5.4, 2.8, -4, 0xffe0b8, 42, 9);
  o.light(10.5, 2.5, -1.7, 0xdfeaff, 30, 7);
  o.light(-2.6, 2.6, -11, 0xffd2a0, 46, 10);
  o.light(5, 1.4, -13.2, 0xffb370, 10, 5);
  o.light(5.4, 2.6, -8, 0xffd2a0, 34, 8);
  o.light(-2.6, 0.8, -14.2, 0xff8a3a, 7, 4);
  const flame = o.piece((k) => k.box('screen', 0, 0, 0, 1.6, 0.5, 0.004, 0), -2.6, 0.75, -14.65);
  const burn = new T.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 p=vec2(v.x*7.,v.y*2.4-t*1.7);float f=n(p)*.6+n(p*2.3+t*.4)*.4;f*=1.25-v.y;f*=smoothstep(0.,.16,v.x)*smoothstep(1.,.84,v.x);
      float a=smoothstep(.34,.8,f);gl_FragColor=vec4(vec3(3.,.9,.14)*a+vec3(2.,1.6,.7)*a*a*a,1.);}`,
  });
  flame.traverse((c) => c.isMesh && (c.material = burn));

  // --- The car ------------------------------------------------------------------------
  const model = w.car.displayModel(), stand = new T.Group();
  model.visible = true;
  model.traverse((c) => {
    if (!c.isMesh) return;
    const swap = (q) => {
      if (q?.name !== 'Paint') return q;
      const g = q.clone();
      g.color.set(GOLD);
      return g;
    };
    c.material = Array.isArray(c.material) ? c.material.map(swap) : swap(c.material);
    c.layers.set(1);
  });
  stand.add(model);
  stand.position.set(0, 0.07, 0);
  o.root.add(stand);
  const hubs = ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'].map((n) => model.getObjectByName(n));
  const jacks = o.piece((k) => {
    for (const x of [-0.62, 0.62]) for (const z of [-1.3, 1.3]) k.turn('red', [[0, 0], [0.13, 0], [0.12, 0.02], [0.035, 0.1], [0.03, 0.2], [0.055, 0.21], [0.055, 0.23], [0, 0.23]], x, 0.07, z, 20);
  });
  o.solid(-1.15, -2.4, 1.15, 2.4, 1.2);
  o.finish();

  const g = w.g;
  let phase = 'stripped', hasWheels = false, hasKeys = false;
  const carAt = 2.6;
  const say = w.say;
  function fit() {
    if (!hasWheels) return say('No wheels · There must be spares down here');
    if (phase !== 'stripped') return;
    // Four wheels, one after another, then down off the stands.
    const from = w.p.clone();
    w.play({
      length: 9.6,
      update(t, dt, cam) {
        const i = Math.min(3, Math.floor(t / 1.9)), u = (t - i * 1.9) / 1.9;
        const order = [0, 2, 3, 1];
        order.forEach((n, k) => {
          const hub = hubs[n];
          if (!hub) return;
          hub.visible = t > k * 1.9 + 0.35;
          const q = ease(clamp((t - k * 1.9 - 0.35) / 0.7, 0, 1));
          hub.position.x = hub.userData.home + (n % 2 ? 1 : -1) * 0.75 * (1 - q);
          hub.rotation.x = (1 - q) * 3 + ease(clamp((t - k * 1.9 - 1.1) / 0.5, 0, 1)) * 2;
          if (w.crossed(t, dt, k * 1.9 + 1.05)) w.sound.cue('thud');
          if (w.crossed(t, dt, k * 1.9 + 1.2) || w.crossed(t, dt, k * 1.9 + 1.45)) w.sound.cue('wrench');
        });
        const down = ease(clamp((t - 7.9) / 0.9, 0, 1));
        model.position.y = lerp(0.12, 0, down);
        jacks.visible = down < 0.5;
        if (w.crossed(t, dt, 8.7)) w.sound.cue('slam');
        const n = order[i], sx = n % 2 ? 1 : -1, sz = n < 2 ? -1.35 : 1.3;
        const eye = t > 7.7 ? o.at(3.9, 4.2, 1.35) : o.at(sx * lerp(2.9, 2.3, u), sz + 0.9 - u * 0.5, 0.85);
        cam.position.copy(eye);
        cam.up.set(0, 1, 0);
        cam.lookAt(t > 7.7 ? o.at(0, 0, 0.5) : o.at(sx * 0.7, sz, 0.42));
        cam.fov = t > 7.7 ? 46 : 42;
        w.stage(o.at(sx * 2, sz, 1.8), 0xfff0dc, 16, 6);
      },
      done() {
        phase = 'whole';
        settle();
        w.p.copy(from);
        say(hasKeys ? 'Four wheels on · She’s ready' : 'Four wheels on · Ask Sterling for the keys');
      },
    });
  }
  function settle() {
    for (const hub of hubs) if (hub) {
      hub.visible = phase !== 'stripped';
      hub.position.x = hub.userData.home;
      hub.rotation.x = 0;
    }
    model.position.y = phase === 'stripped' ? 0.12 : 0;
    jacks.visible = phase === 'stripped';
  }
  for (const hub of hubs) if (hub) hub.userData.home = hub.position.x;
  function drive() {
    if (!hasKeys) return say('Locked · Sterling has the keys');
    // The shutter lifts on headlights, then the street.
    w.play({
      length: 5.2,
      update(t, dt, cam) {
        if (w.crossed(t, dt, 0.2)) w.sound('door', w.p);
        if (w.crossed(t, dt, 0.9)) w.sound.cue('crank');
        if (w.crossed(t, dt, 1.6)) w.sound.cue('shutter');
        const turn = ease(clamp((t - 1.4) / 1.8, 0, 1)), go = ease(clamp((t - 3.3) / 1.9, 0, 1));
        stand.rotation.y = turn * Math.PI * 0.5;
        stand.position.x = -go * 7.6;
        stand.position.z = -go * 0.4;
        cam.position.copy(o.at(lerp(4.4, 2.2, turn), lerp(3.4, 3.6, turn), lerp(1.2, 1.7, turn)));
        cam.up.set(0, 1, 0);
        cam.lookAt(o.at(stand.position.x * 0.7, 0, 0.5));
        cam.fov = 50;
        w.stage(o.at(2, 2, 2.6), 0xfff0dc, 14, 8);
      },
      done() {
        phase = 'gone';
        stand.visible = false;
        w.takeHuracan(GOLD);
      },
    });
  }
  o.spot('wheels', 11.4, 0.9, 1.5, 'Take the four wheels', () => {
    hasWheels = true;
    wheels.visible = false;
    w.act('take');
    w.sound.cue('thud');
    say('Four wheels · Fit them to the car');
  }, () => !hasWheels);
  // Sterling Vane built all this for one. He would like it to have been for something.
  const berth = new T.Group();
  berth.position.set(2.15, 0, 1.5);
  berth.rotation.y = Math.PI + 0.55;
  o.root.add(berth);
  const owner = w.cast(berth, 'sterling', 'stand', 'talk');
  o.solid(1.95, 1.3, 2.35, 1.7, 1.8);
  let telling = false;
  const chat = (text, hold = 3.1) => {
    say('Sterling Vane · ' + text);
    g.message = hold;
    owner.speaking = hold;
  };
  o.spot('owner', 2.15, 1.5, 2, 'Talk to Sterling Vane', () => {
    if (telling) return;
    w.act('greet');
    if (hasKeys) return chat(phase === 'stripped' ? (hasWheels ? 'Wheels go on the corners. Go ahead.' : 'Her wheels are in the store room.') : 'She’s yours. Don’t bring her back.');
    telling = true;
    const lines = ['Forty million dollars to be alone down here. It worked.', 'She’s never seen a road. Solid gold, and I’ve only ever polished her.', 'Take the keys. Somebody should drive her before the end.'];
    lines.forEach((line, i) => w.later(i * 3.3, () => telling && chat(line)));
    w.later(7.3, () => {
      if (!telling) return;
      owner.perform('offer');
      w.act('receive');
    });
    w.later(8.9, () => {
      if (!telling) return;
      telling = false;
      hasKeys = true;
      w.sound.cue('keys');
      say(hasWheels || phase !== 'stripped' ? 'Huracán keys · Solid gold fob' : 'Huracán keys · Now find her four wheels');
      g.message = 4;
    });
  });
  o.spot('car', 0, 0, carAt, () => (phase === 'stripped' ? (hasWheels ? 'Fit the wheels' : 'Look at the Huracán') : 'Drive the gold Huracán'), () => (phase === 'stripped' ? fit() : drive()), () => phase !== 'gone');
  let supplies = false;
  o.spot('supplies', 10, -4.1, 1.5, 'Take emergency supplies', () => {
    supplies = true;
    w.act('take');
    g.meds = 3;
    g.armor = 75;
    say('Three medkits · Armor +75 · ' + (w.supply(4) ?? 'Rations'));
  }, () => !supplies);
  let bar = false;
  o.spot('bar', 5, -8, 1.4, 'Pour a drink', () => {
    bar = true;
    w.act('heal');
    g.hp = 100;
    say('Thirty-year single malt · Health restored');
  }, () => !bar);
  settle();
  return {
    ...o,
    entry: { x: 0, z: 6.6, yaw: 0 },
    exit: { x: 0, z: 6.9, reach: 0.95 },
    exitTitle: 'Climb the ladder',
    tone: [0xffe9cf, 0x7d6a58, 0.42],
    torch: 9,
    step: 'tap_',
    get gone() {
      return phase === 'gone';
    },
    get hi() {
      return 3.6;
    },
    update(dt, t, camera) {
      owner.live(dt, camera.position);
      burn.uniforms.t.value = t;
      if (phase !== 'gone' && g.mode !== 'CUTSCENE') stand.rotation.y = 0;
    },
    reset() {
      phase = 'stripped';
      hasWheels = hasKeys = supplies = bar = telling = false;
      stand.visible = wheels.visible = true;
      stand.position.set(0, 0.07, 0);
      stand.rotation.y = 0;
      settle();
    },
  };
}
export const GOLD = '#d8a02c';
