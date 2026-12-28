import * as T from 'three';
import { flatten, loadModel } from '../systems/Models.js';
import { park } from '../Park.js';

// Malgrath sleeps beside the fountain in Hollow Park. The sculpt is one bind
// pose; it is weighted here to its own skeleton and posed procedurally.
export const TITLE = ['Malgrath', 'The Thrice-Eyed'];
const SCALE = 1.86,
  LIFE = 5200;
const V = (x, y, z) => new T.Vector3(x, y, z);
const { clamp, lerp, smoothstep, damp } = T.MathUtils;
const ease = (x) => smoothstep(x, 0, 1);
// name: parent, joint, far end of the bone, radius of influence
const rig = {
  Hips: [null, [0, 0.98, 0], [0, 1.12, 0], 0.27],
  Chest: ['Hips', [0, 1.2, 0], [0, 1.62, 0.08], 0.31],
  Head: ['Chest', [0, 1.62, -0.12], [0, 1.82, -0.19], 0.14],
  Jaw: ['Head', [0, 1.68, -0.17], [0, 1.61, -0.28], 0.05],
};
for (const [k, s] of [['L', -1], ['R', 1]]) {
  rig['Arm' + k] = ['Chest', [s * 0.35, 1.5, 0], [s * 0.54, 1.15, -0.01], 0.13];
  rig['Fore' + k] = ['Arm' + k, [s * 0.55, 1.13, -0.01], [s * 0.7, 0.8, -0.08], 0.105];
  rig['Hand' + k] = ['Fore' + k, [s * 0.71, 0.77, -0.09], [s * 0.76, 0.5, -0.16], 0.09];
  rig['Leg' + k] = ['Hips', [s * 0.15, 0.93, 0], [s * 0.2, 0.52, -0.04], 0.16];
  rig['Shin' + k] = ['Leg' + k, [s * 0.2, 0.5, -0.05], [s * 0.21, 0.14, 0.02], 0.1];
  rig['Foot' + k] = ['Shin' + k, [s * 0.21, 0.1, 0.02], [s * 0.25, 0.04, -0.2], 0.08];
}
const names = Object.keys(rig);

export async function boss(scene, world, nav, sound, fx, game, car) {
  const model = await loadModel('assets/actors/boss.glb'),
    root = new T.Group(),
    bones = {},
    pulse = { value: 0 },
    eyes = { value: V(0, 0, 0) };
  scene.add(root);
  root.scale.setScalar(SCALE);
  for (const n of names) {
    const b = (bones[n] = new T.Bone()),
      [parent, at] = rig[n],
      from = parent ? rig[parent][1] : [0, 0, 0];
    b.name = n;
    b.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
    (parent ? bones[parent] : root).add(b);
  }
  root.updateMatrixWorld(true);
  const list = names.map((n) => bones[n]),
    skeleton = new T.Skeleton(list);
  const skins = {};
  function skin(kind) {
    if (skins[kind]) return skins[kind];
    const look = {
      Hide: { roughness: 0.56, clearcoat: 0.32, clearcoatRoughness: 0.35 },
      Boil: { roughness: 0.22, clearcoat: 1 },
      Eye: { roughness: 0.05, clearcoat: 1 },
      Tooth: { roughness: 0.35 },
      Maw: { roughness: 0.14, clearcoat: 0.8 },
      Claw: { roughness: 0.3 },
      Bark: { roughness: 0.95 },
      Twine: { roughness: 0.95 },
    }[kind] ?? { roughness: 0.7 };
    const m = new T.MeshPhysicalMaterial({ vertexColors: true, side: T.DoubleSide, ...look });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { pulse, eyes, grain: { value: world.noise } });
      shader.vertexShader = 'varying vec3 bindAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nbindAt=position;');
      const glow = {
        // Rot-light crawls along the veins and swells in the boils.
        Hide: `float a=textureLod(grain,bindAt.xy*.23+bindAt.z*.11,2.5).b-.5,b=textureLod(grain,bindAt.zy*.31+.37,2.5).b-.5;
          float vein=smoothstep(.035,.0,abs(a+b*.6))*smoothstep(.35,.8,textureLod(grain,bindAt.xy*.07,2.5).b);
          totalEmissiveRadiance+=vec3(.07,.26,.025)*vein*pulse*(.65+.35*sin(bindAt.y*9.-pulse*7.));`,
        Boil: 'totalEmissiveRadiance+=vColor*vec3(.7,1.,.2)*(.35+pulse*1.6);',
        Eye: 'float lid=bindAt.y>1.755?eyes.z:bindAt.x<0.?eyes.x:eyes.y;diffuseColor.rgb*=.15+.85*min(1.,lid);totalEmissiveRadiance+=vColor*vColor*lid*6.;',
      }[kind] ?? '';
      shader.fragmentShader = 'varying vec3 bindAt;uniform float pulse;uniform vec3 eyes;uniform sampler2D grain;\n' + shader.fragmentShader
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 pore=texture2D(grain,bindAt.xy*2.1+bindAt.z).rgb+texture2D(grain,bindAt.zy*2.7).grb-1.;
          normal=normalize(normal+pore*${kind === 'Eye' || kind === 'Tooth' ? '.02' : '.2'});`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + glow);
    };
    m.customProgramCacheKey = () => 'boss' + kind;
    return (skins[kind] = m);
  }
  const p = V(0, 0, 0),
    a = V(0, 0, 0),
    b = V(0, 0, 0),
    c = V(0, 0, 0);
  model?.traverse((o) => {
    if (!o.isMesh) return;
    const g = flatten(o, model),
      { position } = g.attributes,
      index = new Uint16Array(position.count * 4),
      weight = new Float32Array(position.count * 4);
    g.setAttribute('color', o.geometry.attributes.color);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      const near = names.map((n, k) => {
        if (n === 'Jaw') return [0, k];
        const [, from, to, r] = rig[n];
        a.set(...from);
        b.set(...to).sub(a);
        const t = clamp(c.copy(p).sub(a).dot(b) / b.lengthSq(), 0, 1),
          d = c.copy(a).addScaledVector(b, t).distanceTo(p);
        // Limbs never pull on the opposite side of the body.
        if (/[LR]$/.test(n) && Math.sign(p.x) !== (n.endsWith('L') ? -1 : 1) && Math.abs(p.x) > 0.02) return [0, k];
        return [Math.pow(r / Math.max(0.01, d), 7), k];
      });
      near.sort((x, y) => y[0] - x[0]);
      const total = near[0][0] + near[1][0] + near[2][0];
      for (let k = 0; k < 3; k++) {
        index[i * 4 + k] = near[k][1];
        weight[i * 4 + k] = near[k][0] / total;
      }
      if (/^(Hide|Tooth|Maw)$/.test(o.material.name)) {
        const jaw = smoothstep(-p.y, -1.652, -1.622) * smoothstep(-p.z, 0.2, 0.26) * smoothstep(p.y, 1.545, 1.575);
        for (let k = 0; k < 3; k++) weight[i * 4 + k] *= 1 - jaw;
        index[i * 4 + 3] = names.indexOf('Jaw');
        weight[i * 4 + 3] = jaw;
      }
    }
    g.setAttribute('skinIndex', new T.BufferAttribute(index, 4));
    g.setAttribute('skinWeight', new T.BufferAttribute(weight, 4));
    const mesh = new T.SkinnedMesh(g, skin(o.material.name));
    mesh.bind(skeleton, root.matrixWorld);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    root.add(mesh);
  });

  // A torn cloak, simulated, hangs from the shoulder blades.
  const chestInverse = new T.Matrix4().copy(bones.Chest.matrixWorld).invert(),
    hang = new T.Matrix4();
  const cloak = world.fabric.sheet({
    width: 0.86 * SCALE, height: 1.24 * SCALE, cols: 14, rows: 18, tint: '#2b2a20', live: true, reach: 80, weight: 1.2,
    anchor(u, v, out) {
      const w = (u - 0.5) * 2;
      out.set(w * 0.4, 1.56 - 0.1 * w * w - v * 1.24, 0.36 - 0.16 * w * w + v * 0.05).multiplyScalar(SCALE).applyMatrix4(hang.multiplyMatrices(bones.Chest.matrixWorld, chestInverse));
    },
    pinned: (i, j) => j === 0,
  });
  const pads = [['Chest', 0.56, 0.2], ['Hips', 0.46, 0], ['LegL', 0.32, -0.3], ['LegR', 0.32, -0.3]].map(([bone, r, y]) => ({ bone: bones[bone], y, ball: world.fabric.collider(r) }));
  // Expanding shock ring for the stomp.
  const ring = new T.Mesh(
    new T.RingGeometry(0.86, 1, 96, 1).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { life: { value: 0 } },
      vertexShader: 'varying vec3 q;void main(){q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 q;uniform float life;void main(){float r=(length(q.xz)-.86)/.14,a=atan(q.z,q.x);float t=.6+.4*sin(a*37.+sin(a*11.)*3.);gl_FragColor=vec4(vec3(.22,.8,.08)*life*t*r*r*1.6,1.);}',
    }),
  );
  ring.visible = false;
  ring.layers.set(1);
  scene.add(ring);

  const state = { mode: 'SLEEP', hp: LIFE, seen: false, clock: 0, act: null, u: 0, struck: false, rest: 1.5, wave: 0, waved: false, phase: 1, stride: 0, speed: 0, shown: 0, lag: LIFE, felled: 0 };
  // He kneels on whichever side of the fountain you are coming from.
  const lair = world.park.lair.clone();
  function settle(target) {
    const dx = target.x - park.x, dz = target.z - park.z, spots = [[0, -13], [0, 13], [-13, 0], [13, 0]]
      .filter(([x, z]) => !nav.blocked(park.x + x, park.z + z, 1))
      .sort((m, k) => k[0] * dx + k[1] * dz - m[0] * dx - m[1] * dz);
    if (!spots.length) return;
    lair.set(park.x + spots[0][0], lair.y, park.z + spots[0][1]);
    if (lair.distanceToSquared(root.position) < 1) return;
    root.position.copy(lair);
    root.rotation.y = facing(target);
    apply(0, true);
    cloak.settle();
  }
  const want = {},
    q = new T.Quaternion(),
    e = new T.Euler();
  const set = (n, x = 0, y = 0, z = 0) => (want[n] = [x, y, z]);
  // Poses are joint angles; positive x swings a limb forward.
  function compose() {
    const t = state.clock,
      breathe = Math.sin(t * 1.7),
      u = state.u;
    for (const n of names) set(n);
    set('Chest', -0.2 + 0.03 * breathe);
    set('Head', 0.16 + 0.04 * Math.sin(t * 0.9), 0.1 * Math.sin(t * 0.7));
    set('Jaw', -0.12 - 0.05 * breathe);
    for (const [k, s] of [['L', -1], ['R', 1]]) {
      set('Arm' + k, 0.2 + 0.04 * breathe, 0, s * -0.12);
      set('Fore' + k, 0.35);
      set('Hand' + k, 0.15);
      set('Leg' + k, 0.16, 0, s * 0.05);
      set('Shin' + k, -0.34);
      set('Foot' + k, 0.18);
    }
    if (state.speed > 0.15 && !state.act) {
      const f = Math.sin(state.stride), g = Math.cos(state.stride), run = clamp((state.speed - 2) / 4, 0, 1), amp = 0.46 + 0.3 * run;
      set('Hips', -0.05 - 0.18 * run, 0.1 * f, 0.07 * g);
      set('Chest', -0.24 - 0.3 * run, -0.18 * f, -0.09 * g);
      set('Head', 0.22 + 0.36 * run, 0.08 * f);
      for (const [k, s] of [['L', -1], ['R', 1]]) {
        set('Leg' + k, 0.12 + s * f * amp, 0, s * 0.05);
        set('Shin' + k, -0.3 - Math.max(0, s * g) * (0.7 + 0.5 * run));
        set('Foot' + k, 0.16 - s * f * 0.2);
        set('Arm' + k, 0.24 - s * f * (0.36 + 0.3 * run), 0, s * (0.05 + 0.2 * run));
        set('Fore' + k, 0.42 + 0.3 * run);
      }
    }
    if (state.mode === 'SLEEP' || state.mode === 'INTRO') {
      // Down on one knee with the head bowed.
      const up = state.mode === 'INTRO' ? ease((u - 5.1) / 1.5) : 0, keep = (n, x, y = 0, z = 0) => (want[n] = [x, y, z].map((v, i) => lerp(v, want[n][i], up)));
      keep('Hips', -0.12);
      keep('Chest', -0.62 + 0.03 * breathe);
      keep('Head', lerp(-0.42, 0.42, state.mode === 'INTRO' ? ease((u - 2.5) / 1.2) : 0));
      keep('LegL', 0.1, 0, -0.08); keep('ShinL', -1.5); keep('FootL', -0.5);
      keep('LegR', 1.5, 0, 0.12); keep('ShinR', -1.55); keep('FootR', 0.2);
      keep('ArmL', 0.42, 0, -0.1); keep('ForeL', 0.5); keep('ArmR', 0.95, 0, -0.05); keep('ForeR', 0.7);
      if (state.mode === 'INTRO') roar(ease((u - 6.5) / 0.4) * (1 - ease((u - 8.6) / 0.6)));
    }
    if (state.act === 'slam') {
      const lift = ease(u / 0.72) * (1 - ease((u - 0.86) / 0.13)), drop = ease((u - 0.86) / 0.13) * (1 - ease((u - 1.35) / 0.7));
      add('Chest', 0.42 * lift - 0.72 * drop); add('Hips', 0.06 * lift - 0.24 * drop); add('Head', 0.1 * lift + 0.5 * drop); add('Jaw', -0.5 * (lift + drop));
      for (const [k, s] of [['L', -1], ['R', 1]]) { add('Arm' + k, 2.55 * lift + 1.0 * drop, 0, s * -0.32 * lift); add('Fore' + k, 0.35 * lift - 0.3 * drop); add('Leg' + k, 0.45 * drop); add('Shin' + k, -0.75 * drop); add('Foot' + k, 0.3 * drop); }
    }
    if (state.act === 'sweep') {
      const back = ease(u / 0.5) * (1 - ease((u - 0.56) / 0.2)), through = ease((u - 0.56) / 0.2) * (1 - ease((u - 1) / 0.6));
      add('Chest', -0.15 * through, -0.75 * back + 0.85 * through); add('Hips', 0, -0.25 * back + 0.3 * through);
      add('ArmR', 1.15 * back + 1.3 * through, 0.5 * back - 0.4 * through, 1.0 * back + 0.35 * through); add('ForeR', 0.5 * back - 0.1 * through); add('Head', 0, 0.5 * back - 0.5 * through); add('Jaw', -0.4 * (back + through));
    }
    if (state.act === 'stomp') {
      const lift = ease(u / 0.6) * (1 - ease((u - 0.72) / 0.12)), drop = ease((u - 0.72) / 0.12) * (1 - ease((u - 1.1) / 0.5));
      add('LegR', 1.25 * lift + 0.2 * drop); add('ShinR', -1.0 * lift - 0.3 * drop); add('LegL', 0.1 * lift + 0.35 * drop); add('ShinL', -0.15 * lift - 0.55 * drop); add('Chest', 0.2 * lift - 0.35 * drop, 0, -0.14 * lift);
      for (const [k, s] of [['L', -1], ['R', 1]]) add('Arm' + k, 0.3 * lift, 0, s * 0.75 * lift);
    }
    if (state.act === 'roar') roar(ease(u / 0.35) * (1 - ease((u - 1.9) / 0.5)));
    if (state.act === 'charge') {
      const set_ = ease(u / 0.4) * (1 - ease((u - 0.8) / 0.2));
      add('Chest', -0.35 * set_); add('LegL', 0.5 * set_); add('ShinL', -0.8 * set_); add('LegR', -0.2 * set_);
      if (u > 0.8) { const f = Math.sin(state.stride); for (const [k, s] of [['L', -1], ['R', 1]]) { add('Leg' + k, s * f * 0.75); add('Shin' + k, -Math.max(0, s * Math.cos(state.stride)) * 1.1); add('Arm' + k, 0.9 - s * f * 0.4, 0, s * 0.35); } add('Chest', -0.4); add('Head', 0.45); add('Jaw', -0.5); }
    }
    if (state.mode === 'DYING') {
      const knees = ease(u / 0.9), over = ease((u - 1.5) / 0.75);
      for (const k of ['L', 'R']) { add('Leg' + k, 0.05 * knees - 0.1 * over); add('Shin' + k, -1.35 * knees + 1.2 * over); add('Foot' + k, -0.6 * knees); add('Arm' + k, 0.3 * knees + 1.5 * over, 0, k === 'L' ? -0.3 * over : 0.3 * over); }
      add('Hips', -1.42 * over); add('Chest', 0.35 * knees - 0.35 * over); add('Head', 0.6 * knees - 0.2 * over, 0.7 * over); add('Jaw', -0.6 * knees);
    }
    function add(n, x, y = 0, z = 0) { const w = want[n]; w[0] += x; w[1] += y; w[2] += z; }
    function roar(k) {
      const shake = Math.sin(t * 47) * 0.035 * k;
      add('Chest', 0.36 * k + shake); add('Head', 0.42 * k, shake * 2, shake); add('Jaw', -0.75 * k);
      for (const [n, s] of [['L', -1], ['R', 1]]) { add('Arm' + n, 0.25 * k, 0, s * 0.85 * k); add('Fore' + n, 0.5 * k); add('Hand' + n, 0.3 * k); }
    }
  }
  function apply(dt, snap) {
    compose();
    const k = snap ? 1 : 1 - Math.exp(-dt * (state.act ? 24 : 11));
    for (const n of names) bones[n].quaternion.slerp(q.setFromEuler(e.set(...want[n], 'YXZ')), k);
    // Plant whichever knee or sole is lowest on the bricks.
    bones.Hips.position.y = 0.98;
    root.updateMatrixWorld(true);
    let low = Infinity;
    const base = root.position.y;
    for (const s of ['L', 'R']) for (const [n, r] of [['Foot', 0.1], ['Shin', 0.11]]) low = Math.min(low, a.setFromMatrixPosition(bones[n + s].matrixWorld).y - base - r * SCALE);
    if (state.mode === 'DYING') low = Math.min(low, a.setFromMatrixPosition(bones.Chest.matrixWorld).y - base - 0.34 * SCALE);
    bones.Hips.position.y -= low / SCALE;
    root.updateMatrixWorld(true);
    for (const pad of pads) pad.ball.p.set(0, pad.y, 0.02).applyMatrix4(pad.bone.matrixWorld);
  }

  const bar = document.getElementById('boss'),
    fill = bar.querySelector('i'),
    ghost = bar.querySelector('u'),
    banner = document.getElementById('banner');
  function announce(main, sub = '', time = 3.4) {
    banner.innerHTML = '<b></b><span></span>';
    banner.firstChild.textContent = main;
    banner.lastChild.textContent = sub;
    banner.classList.remove('show', 'high');
    void banner.offsetWidth;
    banner.style.setProperty('--hold', time + 's');
    banner.classList.add('show');
  }
  function reset(fresh) {
    if (fresh) state.seen = false;
    Object.assign(state, { mode: 'SLEEP', hp: LIFE, lag: LIFE, act: null, u: 0, rest: 1.4, wave: 0, phase: 1, speed: 0, felled: 0 });
    root.position.copy(lair);
    root.rotation.set(0, Math.PI, 0);
    root.visible = true;
    pulse.value = 0.05;
    eyes.value.set(0, 0, 0);
    ring.visible = false;
    bar.hidden = true;
    game.duel = false;
    apply(0, true);
    cloak.off = false;
    cloak.settle();
  }
  const facing = (target) => Math.atan2(root.position.x - target.x, root.position.z - target.z);
  function turn(target, rate, dt) {
    const d = facing(target) - root.rotation.y;
    root.rotation.y += clamp(Math.atan2(Math.sin(d), Math.cos(d)), -rate * dt, rate * dt);
  }
  function travel(target, speed, dt) {
    a.subVectors(target, root.position).setY(0).normalize();
    const step = speed * dt;
    if (nav.blocked(root.position.x + a.x * 1.1, root.position.z + a.z * 1.1, 0.7)) nav.steer(root.position, a);
    const x = root.position.x + a.x * step, z = root.position.z + a.z * step;
    let moved = false;
    if (!nav.blocked(x, root.position.z, 0.62)) { root.position.x = x; moved = true; }
    if (!nav.blocked(root.position.x, z, 0.62)) { root.position.z = z; moved = true; }
    const before = state.stride;
    state.stride += (step * 1.55) / SCALE + (speed > 4 ? dt * 3 : 0);
    if (Math.floor(before / Math.PI) !== Math.floor(state.stride / Math.PI)) {
      sound('stomp', root.position);
      game.shake = Math.max(game.shake, 0.09);
    }
    return moved;
  }
  function begin(act) {
    state.act = act;
    state.u = 0;
    state.struck = false;
    if (!act) return;
    if (act === 'roar') { sound('roar', root.position, 0.95); game.shake = 1.1; }
    else if (act !== 'stomp') sound('snarl', root.position, 0.6);
  }
  const front = (reach) => b.set(-Math.sin(root.rotation.y), 0, -Math.cos(root.rotation.y)).multiplyScalar(reach).add(root.position);
  function dust(at, n, spread) {
    for (let i = 0; i < n; i++) fx.emit(c.set(at.x + (Math.random() - 0.5) * spread, root.position.y + 0.15, at.z + (Math.random() - 0.5) * spread), 3);
  }
  function hurtBy(damage, reach, target, exposed) {
    if (exposed && target.distanceTo(root.position) < reach) game.damage(damage);
  }
  // Attack timings, in seconds from the first frame of the wind-up.
  function fight(dt, target, exposed) {
    const d = a.copy(target).setY(root.position.y).distanceTo(root.position),
      haste = state.phase === 2 ? 1.28 : 1;
    state.speed = 0;
    if (state.act) {
      state.u += dt * haste;
      const { u, act } = state, hit = { slam: 0.95, sweep: 0.68, stomp: 0.82, charge: 9, roar: 9 }[act];
      if (u < hit - 0.2) turn(target, 2.4, dt);
      if (!state.struck && u >= hit) {
        state.struck = true;
        game.shake = act === 'sweep' ? 0.15 : 0.6;
        if (act !== 'sweep') sound('stomp', root.position);
        if (act === 'slam') { front(2.2); dust(b, 7, 3); front(2.2); hurtBy(36, 4.9, target, exposed && target.distanceTo(b) < 2.9); }
        if (act === 'sweep') { front(1); hurtBy(24, 4.1, target, exposed && a.copy(target).sub(root.position).normalize().dot(front(1).sub(root.position)) > -0.1); }
        if (act === 'stomp') { state.wave = 0.01; state.waved = false; ring.position.copy(root.position).y += 0.12; dust(root.position, 6, 2.6); }
      }
      if (act === 'charge' && u > 0.8) {
        turn(target, 0.75, dt);
        const moved = travel(front(3).clone(), 7.6 * haste, dt);
        if (!state.struck && exposed && target.distanceTo(root.position) < 2.2) { state.struck = true; game.damage(30); game.shake = 0.6; }
        if (!moved || u > 2.7) { begin(null); state.rest = 1.1; if (!moved) { sound('stomp', root.position); dust(front(1), 5, 2); state.rest = 2.4; } }
      } else if (u > { slam: 2, sweep: 1.6, stomp: 1.6, roar: 2.4, charge: 9 }[act]) {
        state.act = null;
        state.rest = (0.45 + Math.random() * 0.9) / haste;
      }
      return;
    }
    turn(target, 2.1, dt);
    if (state.phase === 1 && state.hp < LIFE * 0.5) {
      state.phase = 2;
      begin('roar');
      game.rally?.();
      return;
    }
    state.rest -= dt;
    if (state.rest <= 0) {
      if (d < 3.9) return begin(Math.random() < 0.45 ? 'slam' : Math.random() < 0.65 ? 'sweep' : 'stomp');
      if (d > 7 && d < 26 && Math.random() < dt * 1.1) return begin(Math.random() < 0.6 ? 'charge' : 'stomp');
    }
    if (d > 2.7) {
      state.speed = (state.phase === 2 ? 3.1 : 2.2) * (d > 14 ? 1.35 : 1);
      travel(target, state.speed, dt);
    }
  }
  function ripple(dt, target, exposed) {
    if (!state.wave) return;
    state.wave += dt * 10.5;
    const r = state.wave;
    ring.visible = true;
    ring.scale.set(r, 1, r);
    ring.material.uniforms.life.value = 1 - r / 17;
    // Jumping clears the ring.
    if (exposed && !state.waved && Math.abs(a.copy(target).setY(ring.position.y).distanceTo(ring.position) - r) < 0.55) {
      state.waved = true;
      if (target.y < park.ground + 0.4) game.damage(20);
    }
    if (r > 17) { state.wave = 0; ring.visible = false; }
  }
  const api = {
    state,
    root,
    reset,
    announce,
    bones,
    get active() {
      return state.mode === 'FIGHT';
    },
    // On-foot arrival at the fountain wakes him. Returns true for a cutscene.
    wakes(target) {
      if (!model || state.mode !== 'SLEEP' || Math.hypot(target.x - park.x, target.z - park.z) > 19) return false;
      state.u = 0;
      if (state.seen) {
        state.u = 5.1;
        state.mode = 'FIGHT';
        begin('roar');
        eyes.value.set(1, 1, 1);
        game.duel = true;
        return false;
      }
      state.seen = true;
      state.mode = 'INTRO';
      return true;
    },
    // Three shots: the kneeling figure, the opening eyes, the rise and roar.
    cinema(dt, camera, from, back) {
      const was = state.u;
      state.u += dt;
      state.clock += dt;
      const { u } = state,
        at = (t) => was < t && u >= t;
      if (at(0.05)) sound.cue('dread');
      for (const t of [0.6, 1.4, 2.2]) if (at(t)) sound.cue('heart');
      for (const [t, k] of [[3.0, 'x'], [3.5, 'y'], [4.3, 'z']]) {
        if (at(t)) sound.cue(k === 'z' ? 'toll' : 'heart');
        eyes.value[k] = u > t ? 1 + 2.4 * Math.exp(-(u - t) * 3) : 0;
      }
      if (at(5.2)) sound('stomp', root.position);
      if (at(6.5)) { sound('roar', root.position, 0.9); announce(...TITLE, 3); }
      pulse.value = lerp(0.05, 0.9, ease((u - 4.2) / 2)) + (u > 6.5 && u < 8.6 ? 0.5 : 0);
      root.rotation.y = facing(from);
      apply(dt);
      const d = a.set(-Math.sin(root.rotation.y), 0, -Math.cos(root.rotation.y)).clone(),
        side = V(d.z, 0, -d.x),
        head = V(0, 0.1, -0.08).applyMatrix4(bones.Head.matrixWorld);
      const eye = V(0, 0, 0), look = V(0, 0, 0);
      if (u < 2.6) {
        const k = ease(u / 2.9);
        eye.copy(root.position).addScaledVector(d, lerp(5.2, 3.9, k)).addScaledVector(side, lerp(2.3, 1.3, k)).setY(park.ground + lerp(0.5, 0.8, k));
        look.copy(root.position).setY(park.ground + 1.3);
      } else if (u < 5) {
        const k = (u - 2.6) / 2.4;
        eye.copy(head).addScaledVector(d, lerp(1.75, 1.35, k)).addScaledVector(side, 0.16);
        eye.y += lerp(-0.18, -0.02, k);
        look.copy(head);
      } else {
        const k = ease((u - 5) / 3.4);
        eye.copy(root.position).addScaledVector(d, lerp(3.6, 5.6, k)).addScaledVector(side, lerp(-0.6, -1.6, k)).setY(park.ground + lerp(0.55, 0.9, k));
        look.copy(root.position).setY(lerp(head.y, root.position.y + 2.5, k));
      }
      const rattle = u > 6.5 && u < 8.7 ? 0.045 : 0;
      eye.x += Math.sin(u * 91) * rattle;
      eye.y += Math.sin(u * 77) * rattle;
      camera.position.copy(eye);
      camera.up.set(0, 1, 0);
      camera.lookAt(look);
      camera.fov = u < 2.6 ? 44 : u < 5 ? 30 : 52;
      const home = ease((u - 9) / 0.9);
      if (home) back(home);
      camera.updateProjectionMatrix();
      if (u < 9.9) return false;
      state.mode = 'FIGHT';
      state.act = null;
      state.rest = 0.8;
      eyes.value.set(1, 1, 1);
      game.duel = true;
      return true;
    },
    skip() {
      if (state.mode === 'INTRO' && state.u > 0.4 && state.u < 9) state.u = 9;
    },
    // `exposed` means on foot: a driver can be chased but not hurt.
    update(dt, target, exposed, camera) {
      if (!model) return;
      const range = Math.hypot(camera.position.x - root.position.x, camera.position.z - root.position.z);
      root.visible = range < 130 && state.mode !== 'GONE';
      cloak.off = !root.visible;
      state.clock += dt;
      state.lag = damp(state.lag, state.hp, state.lag - state.hp > 1 ? 2.2 : 9, dt);
      bar.hidden = state.mode !== 'FIGHT';
      fill.style.transform = `scaleX(${state.hp / LIFE})`;
      ghost.style.transform = `scaleX(${state.lag / LIFE})`;
      if (state.mode === 'SLEEP' && Math.hypot(target.x - park.x, target.z - park.z) > 40) settle(target);
      if (!root.visible) return;
      if (state.mode === 'FIGHT') {
        pulse.value = damp(pulse.value, state.phase === 2 ? 1.5 : 0.65, 2, dt);
        const out = Math.max(Math.abs(target.x - park.x), Math.abs(target.z - park.z)) - park.half;
        if (out > 16) return reset(false);
        fight(dt, target, exposed);
        // Ramming him hurts, but he does not give way.
        if (!exposed && nav.vehicle(root.position.x, root.position.z, 0.75) && Math.abs(car.state.speed) > 3) {
          api.hurt(Math.abs(car.state.speed) * 9);
          car.state.speed *= -0.45;
          sound('impact', root.position);
          game.shake = 0.3;
        }
      }
      if (state.mode === 'DYING') {
        state.u += dt;
        pulse.value = damp(pulse.value, 0, 1.2, dt);
        eyes.value.multiplyScalar(Math.exp(-dt * 1.1));
        if (state.u > 2.05 && state.u - dt <= 2.05) { sound('stomp', root.position); game.shake = 0.6; dust(front(1.6), 9, 3.5); }
        if (state.u > 40) state.mode = 'GONE';
      }
      ripple(dt, target, exposed);
      apply(dt);
    },
    // Hit volumes follow the skeleton: head first, then the trunk and limbs.
    test(ray, max) {
      if (state.mode !== 'FIGHT') return null;
      let best = null;
      const ball = new T.Sphere();
      for (const [n, y, z, r, head] of [['Head', 0.1, -0.08, 0.17, true], ['Chest', 0.2, 0, 0.36], ['Hips', 0.08, 0, 0.3], ['LegL', -0.2, 0, 0.17], ['LegR', -0.2, 0, 0.17], ['ShinL', -0.18, 0, 0.14], ['ShinR', -0.18, 0, 0.14], ['ArmL', -0.17, 0, 0.16], ['ArmR', -0.17, 0, 0.16], ['ForeL', -0.16, 0, 0.14], ['ForeR', -0.16, 0, 0.14]]) {
        ball.center.set(0, y, z).applyMatrix4(bones[n].matrixWorld);
        ball.radius = r * SCALE;
        if (!ray.intersectSphere(ball, c)) continue;
        const distance = c.distanceTo(ray.origin);
        if (distance < max && (!best || distance < best.distance)) best = { distance, head: !!head };
      }
      return best;
    },
    hurt(n, head) {
      if (state.mode !== 'FIGHT') return;
      state.hp = Math.max(0, state.hp - n * (head ? 2 : 1));
      if (state.hp) return;
      Object.assign(state, { mode: 'DYING', act: null, u: 0, speed: 0, wave: 0 });
      ring.visible = false;
      game.duel = false;
      game.kills++;
      game.coins += 2500;
      sound('roar', root.position, 0.62);
      sound.cue('felled');
      announce('Horror Vanquished', '+2,500 coins', 4.5);
      for (const s of [-1.6, 1.6]) game.drop?.(c.copy(root.position).add(V(s, 0, 1.4)), 'med');
      game.drop?.(c.copy(root.position).add(V(0, 0, 2.2)), 'Grenade Launcher');
    },
  };
  reset(true);
  return api;
}
