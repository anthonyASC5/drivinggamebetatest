import * as T from 'three';
import { batch } from '../systems/Suite.js';
import { materials } from '../places/Kit.js';

// A helicopter nobody expected crosses the city and lets a crate go. You look
// up, watch it fall a few streets away, and the map takes note.
const { clamp, smoothstep, lerp } = T.MathUtils;
const ease = (x) => smoothstep(x, 0, 1);
const V = (x, y, z) => new T.Vector3(x, y, z);
const PI = Math.PI;
export function airdrop(scene, w, roads) {
  const root = new T.Group();
  scene.add(root);
  root.visible = false;
  let craft, rotor, tail, crate, chute, lines, beam, smoke, built = false;
  const clock = { value: 0 };
  function build() {
    built = true;
    const m = materials(), k = batch(3), put = (n) => (mat, ...a) => k[n](m[mat] ?? mat, ...a);
    const box = put('box'), rod = put('rod'), turn = put('turn'), pipe = put('pipe'), add = put('add');
    // Fuselage from lofted sections, then boom, fin, skids, doors and glazing.
    const loft = (mat, rows, seg = 40) => {
      const p = [], index = [];
      rows.forEach(([z, y, rx, ry, square = 2.6]) => {
        for (let i = 0; i <= seg; i++) {
          const a = (i / seg) * PI * 2, c = Math.cos(a), s = Math.sin(a), n = 2 / square;
          p.push(Math.sign(c) * Math.abs(c) ** n * rx, y + Math.sign(s) * Math.abs(s) ** n * ry, z);
        }
      });
      for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < seg; i++) {
        const q = r * (seg + 1) + i, o = q + seg + 1;
        index.push(q, q + 1, o, q + 1, o + 1, o);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
      g.setIndex(index);
      g.computeVertexNormals();
      add(mat, g);
    };
    loft('navy', [[-3.7, 0.2, 0.02, 0.02], [-3.55, 0.2, 0.34, 0.3], [-3.2, 0.24, 0.66, 0.55], [-2.6, 0.4, 0.95, 0.8, 3], [-1.8, 0.52, 1.08, 0.98, 3.4], [0, 0.55, 1.12, 1.02, 3.8], [1.4, 0.6, 1.08, 0.96, 3.4], [2.3, 0.78, 0.7, 0.66, 2.8], [3.1, 1.0, 0.36, 0.36], [5.2, 1.15, 0.23, 0.24], [7.6, 1.3, 0.13, 0.16], [7.75, 1.3, 0.02, 0.02]]);
    loft('dark', [[-1.5, 1.6, 0.02, 0.02], [-1.3, 1.62, 0.42, 0.24, 3], [0.6, 1.66, 0.52, 0.32, 3.4], [1.8, 1.55, 0.36, 0.26], [2.2, 1.45, 0.05, 0.05]]);
    for (const s of [-1, 1]) {
      add('screen', new T.SphereGeometry(1, 40, 24, s > 0 ? -0.4 : PI - 0.95, 1.35, 0.75, 0.86).scale(1.0, 0.86, 1.35), 0, 0.46, -2.16);
      box('screen', s * 1.115, 0.75, -0.2, 0.02, 0.62, 1.5, 0.008);
      box('dark', s * 1.12, 0.4, -0.2, 0.02, 1.5, 0.03, 0.004);
      rod('dark', s * 1.15, -0.85, -0.3, 0.05, 4, 'z', 24);
      pipe('dark', [[s * 1.15, -0.85, -2.3], [s * 1.13, -0.8, -2.55], [s * 1.08, -0.65, -2.7]], 0.05, 14, 14);
      for (const z of [-1.3, 0.9]) pipe('dark', [[s * 0.6, -0.35, z], [s * 0.95, -0.5, z], [s * 1.15, -0.83, z]], 0.045, 14, 20);
      box('navy', s * 0.75, 1.32, 6.6, 1.3, 0.05, 0.5, 0.02);
      rod('dark', s * 0.36, 1.62, 2.05, 0.13, 0.5, 'z', 28);
    }
    box('navy', 0, 2.0, 7.35, 0.09, 1.5, 0.62, 0.03, 0, -0.42);
    turn('dark', [[0, 0], [0.16, 0], [0.12, 0.3], [0.09, 0.62], [0, 0.62]], 0, 1.9, 0, 32);
    add('red', new T.SphereGeometry(0.06, 20, 14), 0, 2.76, 7.62);
    add('green', new T.SphereGeometry(0.05, 20, 14), 1.4, 1.34, 6.6);
    box('white', 0, -0.52, -2.4, 0.26, 0.1, 0.26, 0.02);
    craft = new T.Group();
    craft.add(k.end());
    const r = batch(2);
    r.turn(m.dark, [[0, 0], [0.22, 0], [0.22, 0.12], [0.1, 0.2], [0, 0.22]], 0, 0, 0, 32);
    for (let i = 0; i < 4; i++) r.box(m.dark, Math.sin((i * PI) / 2) * 2.9, 0.1, Math.cos((i * PI) / 2) * 2.9, 0.24, 0.025, 5.4, 0.008, (i * PI) / 2, 0, 0.05);
    rotor = r.end();
    rotor.position.set(0, 2.5, 0);
    const q = batch(2);
    for (let i = 0; i < 3; i++) q.box(m.dark, 0, Math.cos(i * 2.094) * 0.42, Math.sin(i * 2.094) * 0.42, 0.02, 0.84, 0.1, 0.005, 0, i * 2.094);
    tail = q.end();
    tail.position.set(0.16, 2.35, 7.6);
    craft.add(rotor, tail);
    // A searchlight cone, drawn rather than lit.
    beam = new T.Mesh(new T.ConeGeometry(6, 40, 48, 1, true).translate(0, -20, 0), new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      vertexShader: 'varying float y;varying vec3 n,e;void main(){y=-position.y/40.;n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);e=normalize(-q.xyz);gl_Position=projectionMatrix*q;}',
      fragmentShader: 'varying float y;varying vec3 n,e;void main(){float f=pow(abs(dot(n,e)),1.6)*(1.-y)*(1.-y);gl_FragColor=vec4(vec3(1.,1.12,1.3)*1.2,f*.34);}',
    }));
    beam.position.set(0, -0.5, -2.4);
    craft.add(beam);
    root.add(craft);
    // The crate, under a ribbed parachute.
    const c = batch(3);
    c.box(m.olive ?? m.navy, 0, 0.55, 0, 1.5, 1.0, 1.1, 0.03);
    for (const s of [-1, 1]) {
      for (const h of [0.1, 1.0]) c.box(m.dark, 0, h, s * 0.55, 1.58, 0.1, 0.08, 0.012);
      for (const x of [-0.74, 0, 0.74]) c.box(m.dark, x, 0.55, s * 0.56, 0.1, 1.06, 0.05, 0.01);
      c.rod(m.steel, s * 0.8, 0.6, 0, 0.018, 0.3, 'z');
      c.box(m.hazard, 0, 0.55, s * 0.592, 0.5, 0.22, 0.006, 0.002);
    }
    c.box(m.dark, 0, 1.08, 0, 1.56, 0.08, 1.16, 0.02);
    c.add(m.red, new T.SphereGeometry(0.05, 18, 12), 0.6, 1.16, 0.4);
    crate = c.end();
    const dome = new T.SphereGeometry(2.6, 96, 20, 0, PI * 2, 0, 1.32), { position } = dome.attributes;
    for (let i = 0; i < position.count; i++) {
      const a = Math.atan2(position.getZ(i), position.getX(i)), rib = 1 - 0.07 * Math.abs(Math.cos(a * 8));
      position.setXYZ(i, position.getX(i) * rib, position.getY(i) * 0.82, position.getZ(i) * rib);
    }
    dome.computeVertexNormals();
    const silk = new T.MeshStandardMaterial({ color: 0xc8481f, roughness: 0.9, side: T.DoubleSide, emissive: 0x401004 });
    silk.userData.surface = 'cloth';
    chute = new T.Group();
    chute.add(new T.Mesh(dome, silk));
    const ends = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * PI * 2;
      ends.push(Math.cos(a) * 2.42, 0.53, Math.sin(a) * 2.42, Math.sign(Math.cos(a)) * 0.5, -3.3, Math.sign(Math.sin(a)) * 0.4);
    }
    const cord = new T.BufferGeometry();
    cord.setAttribute('position', new T.Float32BufferAttribute(ends, 3));
    lines = new T.LineSegments(cord, new T.LineBasicMaterial({ color: 0x9a958a }));
    chute.add(lines);
    chute.position.y = 4.4;
    crate.add(chute);
    root.add(crate);
    // Red smoke, tall enough to find over the roofs.
    const n = 90, seed = new Float32Array(n * 3).map(() => Math.random()), g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(seed, 3));
    smoke = new T.Points(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: clock },
      vertexShader: 'uniform float t;varying float f,s;void main(){f=fract(position.x+t*(.05+.02*position.y));s=position.z;float w=f*3.2;vec3 p=vec3(sin(position.y*6.28+t*.5+f*4.)*w*.6+f*f*5.,1.1+f*26.,cos(position.z*6.28+t*.4+f*3.)*w*.6);vec4 q=modelViewMatrix*vec4(p,1.);gl_PointSize=min(260.,(500.+2600.*f)/-q.z);gl_Position=projectionMatrix*q;}',
      fragmentShader: 'varying float f,s;void main(){vec2 v=gl_PointCoord-.5;float d=length(v)+.09*sin(v.x*19.+s*40.)*sin(v.y*17.+s*20.);float a=smoothstep(.5,.05,d)*(1.-f)*smoothstep(0.,.04,f);gl_FragColor=vec4(mix(vec3(1.3,.11,.05),vec3(.24,.05,.045),smoothstep(0.,.35,f)),a*.36);}',
    }));
    smoke.frustumCulled = false;
    root.add(smoke);
    root.traverse((x) => x.layers.set(1));
    scene.userData.tune?.();
  }
  const land = V(0, 0, 0), from = V(0, 0, 0), dir = V(0, 0, 0), look = V(0, 0, 0), side = V(0, 0, 0), a = V(0, 0, 0);
  let wait = 0, state = 'due', age = 0, noise = null, swing = 0;
  // The widest strip of sky from where you stand, as a unit heading.
  const ray = new T.Ray();
  function opening(p) {
    let best = -1;
    for (let i = 0; i < 24; i++) {
      const t = (i / 24) * PI * 2, x = Math.sin(t), z = Math.cos(t);
      let far = 0;
      for (const lift of [0.1, 0.2, 0.34]) far += Math.min(110, w.nav.distance(ray.set(a.set(p.x, p.y + 1.6, p.z), look.set(x, lift, z).normalize()), 110));
      if (far > best) {
        best = far;
        dir.set(x, 0, z);
      }
    }
  }
  function site(p) {
    let best = -2;
    // A stretch of open road a few blocks off.
    for (let i = 0; i < 200; i++) {
      const lane = roads[Math.floor(Math.random() * roads.length)] + (Math.random() < 0.5 ? -4 : 4), along = (Math.random() - 0.5) * 540, across = Math.random() < 0.5;
      const x = across ? along : lane, z = across ? lane : along, d = Math.hypot(x - p.x, z - p.z);
      if (d > 85 && d < 175 && ![[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([u, v]) => w.nav.blocked(x + u, z + v, 0.6))) {
        const along = ((x - p.x) * dir.x + (z - p.z) * dir.z) / d;
        if (along > best) {
          best = along;
          land.set(x, w.nav.floor(x, z), z);
        }
      }
    }
    return best > 0.5 ? land : null;
  }
  const api = {
    get state() {
      return state;
    },
    get target() {
      return state === 'down' ? land : null;
    },
    reset() {
      state = 'due';
      wait = 95 + Math.random() * 60;
      root.visible = false;
      noise?.stop();
      noise = null;
    },
    build: () => built || build(),
    // Time only passes while you are out on the street and nothing else is going on.
    tick(dt, calm) {
      clock.value += dt;
      if (state === 'due' && calm && (wait -= dt) <= 0) api.call();
      if (state !== 'down' || !root.visible) return;
      age += dt;
      // The parachute settles beside the crate.
      const fall = ease(clamp(age / 1.6, 0, 1));
      chute.position.set(fall * 2.2, lerp(4.4, 0.25, fall), fall * 0.8);
      chute.scale.set(1 + fall * 0.15, 1 - fall * 0.86, 1 + fall * 0.1);
      lines.visible = fall < 0.6;
    },
    call() {
      const p = w.p;
      opening(p);
      if (!site(p)) return void (wait = 20);
      api.build();
      state = 'coming';
      noise = w.sound.rotor();
      side.set(-dir.z, 0, dir.x);
      const start = w.g.yaw?.() ?? 0, eye = p.y + 1.58;
      root.visible = true;
      crate.visible = smoke.visible = false;
      chute.scale.setScalar(1);
      chute.position.set(0, 4.4, 0);
      lines.visible = true;
      const view = Math.atan2(-dir.x, -dir.z), turn = Math.atan2(Math.sin(view - start), Math.cos(view - start));
      w.play({
        length: 10.8,
        update(t, dt, cam) {
          clock.value += 0;
          const s = lerp(-62, 235, t / 10.8), high = 19 + 2.5 * Math.sin(t * 0.5);
          craft.position.set(p.x + dir.x * s + side.x * 4, high, p.z + dir.z * s + side.z * 4);
          craft.rotation.set(-0.12, view, 0.05 * Math.sin(t * 1.3), 'YXZ');
          rotor.rotation.y += dt * 27;
          tail.rotation.x += dt * 40;
          beam.rotation.set(0.25 * Math.sin(t * 0.9) - 0.1, 0, 0.25 * Math.cos(t * 1.1));
          const far = craft.position.distanceTo(cam.position);
          noise.set(clamp(9 / Math.max(7, far), 0, 1) * 1.1, 1300 / (1 + far * 0.035));
          // Ten metres past you the hook opens; the chute bites a second later.
          const out = t - 5.0;
          crate.visible = out > 0;
          if (out > 0) {
            const u = clamp(out / 5.4, 0, 1);
            from.set(p.x + dir.x * 78 + side.x * 4, 17, p.z + dir.z * 78 + side.z * 4);
            // The camera sees it drift the whole way down behind the roofs.
            crate.position.copy(from).lerp(a.set(p.x + dir.x * 72, 8, p.z + dir.z * 72), ease(u));
            swing = Math.sin(t * 2.1) * 0.16;
            crate.rotation.set(swing, view, swing * 0.6);
            chute.scale.setScalar(ease(clamp((out - 0.35) / 0.6, 0, 1)) || 0.01);
          }
          if (w.crossed(t, dt, 5.0)) w.sound.cue('latch');
          if (w.crossed(t, dt, 5.4)) w.sound.cue('chute');
          // Listen, find it, follow it over, then hold on the crate.
          const seek = ease(clamp((t - 0.7) / 1.3, 0, 1)), past = ease(clamp((t - 2.2) / 1.2, 0, 1));
          a.copy(craft.position).sub(cam.position.set(p.x, eye + 0.004 * Math.sin(t * 5), p.z));
          const up = Math.atan2(a.y, Math.hypot(a.x, a.z)), hold = ease(clamp((t - 5.6) / 1.2, 0, 1));
          look.copy(crate.position).sub(cam.position);
          const low = Math.atan2(look.y + 2, Math.hypot(look.x, look.z));
          const pitch = lerp(lerp(0, lerp(1.05, clamp(up, 0.1, 1.2), past), seek), low, hold);
          cam.rotation.set(pitch, start + turn * seek, 0.02 * Math.sin(t * 1.1), 'YXZ');
          cam.up.set(0, 1, 0);
          cam.fov = lerp(75, lerp(lerp(66, 40, past), 32, hold), seek);
          // Street glow on its belly, so it is more than a shadow going over.
          w.stage(a.copy(craft.position).addScaledVector(dir, -3).setY(high - 6), 0xbcd0f0, 420, 30);
        },
        done() {
          noise?.stop();
          noise = null;
          craft.visible = false;
          crate.visible = smoke.visible = true;
          crate.position.copy(land);
          crate.rotation.set(0, view, 0);
          chute.scale.setScalar(1);
          smoke.position.copy(land);
          state = 'down';
          age = 0;
          w.face(view, 0);
          const compass = ['north', 'north-west', 'west', 'south-west', 'south', 'south-east', 'east', 'north-east'][((Math.round(Math.atan2(p.x - land.x, p.z - land.z) / (PI / 4)) % 8) + 8) % 8];
          w.sound.cue('toll');
          w.announce('Map updated', 'Airdrop · ' + Math.round(land.distanceTo(p)) + ' m ' + compass, 3.6);
          w.mark({ name: 'Airdrop', x: land.x, z: land.z });
        },
      });
      craft.visible = true;
    },
    open() {
      state = 'taken';
      smoke.visible = false;
      w.act('receive');
      w.sound.cue('latch');
      const want = ['LMG', 'Sniper', 'P90', 'Grenade Launcher'].filter((n) => !w.owned.has(n));
      const prize = want.length ? want[Math.floor(Math.random() * want.length)] : null;
      w.g.armor = 75;
      w.g.meds = 3;
      w.g.coins += 1500;
      const line = prize ? w.acquire(prize) : w.supply(5) ?? 'Rations';
      w.say(line + ' · Armor, medkits, 1,500 coins');
      w.g.message = 4;
      w.mark(null);
      w.later(20, () => state === 'taken' && (root.visible = false));
    },
  };
  api.reset();
  return api;
}
