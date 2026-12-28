import * as T from 'three';

// Vessk came down with the stone, or grew out of it. A tall, crystal-ridden
// body that bends gravity: it drags you in, hurls masonry, and calls the drowned.
export const TITLE = ['Vessk', 'What the Star Left'];
const LIFE = 4600, SCALE = 1.72;
const { clamp, damp, smoothstep, lerp } = T.MathUtils;
const ease = (x) => smoothstep(x, 0, 1);
export function starSpawn(w, o, arena) {
  const { g, nav, sound, fx, horde } = w, body = w.make('scary'), { root, bones } = body;
  root.scale.setScalar(SCALE);
  o.root.add(root);
  body.detail(0);
  // Crystal has pushed through the back, shoulders and one side of the skull.
  const shard = new T.CylinderGeometry(0.004, 0.034, 1, 6, 3).translate(0, 0.5, 0), skinOf = new T.MeshStandardMaterial({ color: 0x6d39c0, roughness: 0.1, emissive: 0x5a18d0, emissiveIntensity: 1.1 });
  skinOf.userData.surface = 'glass';
  const grow = (bone, list) => {
    for (const [x, y, z, rx, rz, len, wide = 1] of list) {
      const m = new T.Mesh(shard, skinOf);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      m.scale.set(wide, len, wide);
      m.layers.set(1);
      bones[bone]?.add(m);
    }
  };
  grow('Chest', Array.from({ length: 22 }, (_, i) => [0.17 * Math.sin(i * 2.4), 0.02 + (i % 7) * 0.05, 0.09 + 0.02 * Math.cos(i), 0.9 + 0.5 * Math.sin(i * 1.7), -0.9 * Math.sin(i * 2.4), 0.12 + 0.24 * Math.abs(Math.sin(i * 3.1)), 0.7 + 0.8 * Math.abs(Math.cos(i))]));
  grow('Head', [[0.05, 0.14, 0.03, 0.3, -0.6, 0.2], [0.07, 0.11, 0.0, 0.1, -1, 0.16], [0.02, 0.17, 0.02, 0.4, -0.2, 0.24, 1.2], [-0.02, 0.16, 0.05, 0.8, 0.1, 0.17], [0.08, 0.06, 0.03, 0.4, -1.4, 0.13]]);
  for (const [n, s] of [['ArmL', -1], ['ArmR', 1], ['ForeR', 1]]) grow(n, Array.from({ length: 6 }, (_, i) => [s * 0.04, -0.03 - i * 0.045, 0.02, 0.5 * Math.sin(i * 3), -s * (1 + 0.4 * Math.sin(i * 2)), 0.08 + 0.12 * Math.abs(Math.sin(i * 2.7))]));
  const eyes = new T.MeshBasicMaterial({ color: 0 }), bead = new T.SphereGeometry(0.0095, 20, 14);
  for (const s of [-1, 1]) {
    const m = new T.Mesh(bead, eyes);
    m.position.set(s * 0.031, 0.114, -0.096);
    m.layers.set(1);
    bones.Head?.add(m);
  }
  // Masonry in orbit. Thrown stones leave the ring and come back by themselves.
  const stone = new T.IcosahedronGeometry(0.2, 5), rockMat = o.m.slab;
  {
    const { position } = stone.attributes, v = new T.Vector3();
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i);
      v.multiplyScalar(1 + 0.22 * Math.sin(v.x * 17 + 1) * Math.sin(v.y * 19) * Math.sin(v.z * 15 + 2) + 0.1 * Math.sin(v.x * 40 + v.y * 33));
      position.setXYZ(i, v.x, v.y * 0.8, v.z * 1.15);
    }
    stone.computeVertexNormals();
  }
  const rocks = Array.from({ length: 6 }, (_, i) => {
    const m = new T.Mesh(stone, rockMat);
    m.layers.set(1);
    m.scale.setScalar(0.75 + (i % 3) * 0.3);
    o.root.add(m);
    return { m, i, fly: 0, v: new T.Vector3(), hit: false };
  });
  const bar = document.getElementById('boss'), [fill, ghost] = [bar.querySelector('i'), bar.querySelector('u')], label = bar.querySelector('span');
  const state = { mode: 'SLEEP', hp: LIFE, lag: LIFE, act: null, u: 0, rest: 1, phase: 1, clock: 0, throws: 0 };
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), ball = new T.Sphere();
  // Everything below works in world space; the root hangs off the place's group.
  const here = (out) => out.copy(root.position).add(o.root.position);
  let clip = 'idle';
  const play = (name, dt, restart) => body.play((clip = name), dt, restart);
  function reset() {
    Object.assign(state, { mode: 'SLEEP', hp: LIFE, lag: LIFE, act: null, u: 0, rest: 1, phase: 1, throws: 0 });
    root.position.set(0, -3.4, arena.z + 1.5);
    root.rotation.set(0, Math.PI, 0);
    root.visible = false;
    eyes.color.setRGB(0, 0, 0);
    for (const r of rocks) {
      r.fly = 0;
      r.m.visible = false;
    }
  }
  reset();
  const toward = (target) => {
    here(b);
    return Math.atan2(b.x - target.x, b.z - target.z);
  };
  function turn(target, rate, dt) {
    const d = toward(target) - root.rotation.y;
    root.rotation.y += clamp(Math.atan2(Math.sin(d), Math.cos(d)), -rate * dt, rate * dt);
  }
  function step(speed, dt) {
    here(b);
    const x = b.x - Math.sin(root.rotation.y) * speed * dt, z = b.z - Math.cos(root.rotation.y) * speed * dt;
    const free = (px, pz) => !nav.blocked(px, pz, 0.55) && Math.hypot(px - arena.x, pz - arena.z) < arena.r;
    let moved = false;
    if (free(x, b.z)) {
      root.position.x += x - b.x;
      moved = true;
    }
    if (free(x, z)) {
      root.position.z += z - b.z;
      moved = true;
    } else if (moved) root.position.z += 0;
    return moved;
  }
  function begin(act) {
    state.act = act;
    state.u = 0;
    state.struck = false;
    if (act === 'bash' || act === 'claw') play(act, 0, true);
    if (act === 'dive') play('lunge', 0, true);
    if (act === 'pull') sound.cue('dread');
    sound(act === 'pull' ? 'roar' : 'snarl', here(c), act === 'pull' ? 0.7 : 0.55);
  }
  const near = (reach) => {
    here(c);
    return Math.hypot(w.p.x - c.x, w.p.z - c.z) < reach;
  };
  function dust(n, wide) {
    here(c);
    for (let i = 0; i < n; i++) fx.emit(b.set(c.x + (Math.random() - 0.5) * wide, 0.15, c.z + (Math.random() - 0.5) * wide), 3);
  }
  function fight(dt, t) {
    const haste = state.phase === 2 ? 1.3 : 1, d = here(c).setY(w.p.y).distanceTo(w.p);
    if (state.phase === 1 && state.hp < LIFE * 0.5) {
      state.phase = 2;
      begin('pull');
      w.announce('It calls the drowned', '', 2);
      for (let i = 0; i < 5; i++) w.later(0.5 + i * 0.5, () => {
        const q = i * 1.26 + 0.5;
        if (state.mode === 'FIGHT') horde.lodge(w.p, [{ x: arena.x + Math.sin(q) * 6.4, z: arena.z + Math.cos(q) * 6.4, kind: ['slow', 'green', 'medium', 'woman', 'slow'][i] }], { follows: true });
      });
      return;
    }
    if (state.act) {
      state.u += dt * haste;
      const { act, u } = state;
      if (act === 'bash' || act === 'claw') {
        const hit = act === 'bash' ? 0.5 : 0.42;
        if (u < hit - 0.1) turn(w.p, 3, dt);
        play(act, dt * haste);
        if (!state.struck && u > hit) {
          state.struck = true;
          sound('stomp', c);
          dust(4, 2.4);
          g.shake = Math.max(g.shake, 0.4);
          if (near(act === 'bash' ? 3.4 : 3)) g.damage(act === 'bash' ? 30 : 22);
        }
        if (u > body.length(act) + 0.15) state.act = null;
      } else if (act === 'dive') {
        play('lunge', dt * haste);
        if (u > 0.22 && u < 0.85) {
          turn(w.p, 0.9, dt);
          step(12 * haste, dt);
          if (!state.struck && near(2)) {
            state.struck = true;
            g.damage(26);
            g.shake = 0.5;
          }
        }
        if (u > 1.05) state.act = null;
      } else if (act === 'pull') {
        // Arms wide, and the room falls towards it. Then the stones let go.
        play('loom', dt);
        turn(w.p, 2.5, dt);
        w.warp(b.copy(c).setY(1.9), 2.6, 0.75 * ease(u / 0.8) * (1 - ease((u - 2.4) / 0.5)), 'boss');
        if (u > 0.5 && u < 2.4) {
          a.subVectors(c, w.p).setY(0);
          const far = a.length();
          a.normalize();
          if (far > 2) nav.move(w.p, a.x * dt * 4.3, a.z * dt * 4.3);
          g.shake = Math.max(g.shake, 0.12);
        }
        rocks.forEach((r, i) => {
          if (r.fly || u < 1.5 + i * 0.22 || state.throws > i) return;
          state.throws = i + 1;
          r.fly = 0.001;
          r.hit = false;
          r.v.copy(w.p).setY(w.p.y + 1.1).sub(b.copy(r.m.position).add(o.root.position)).normalize().multiplyScalar(13 + state.phase * 2);
          sound('swing', b, 0.6);
        });
        if (u > 3.4) {
          state.act = null;
          state.throws = 0;
        }
      }
      if (!state.act) state.rest = (0.35 + Math.random() * 0.8) / haste;
      return;
    }
    turn(w.p, 2.6, dt);
    state.rest -= dt;
    if (state.rest <= 0) {
      if (d < 3) return begin(Math.random() < 0.5 ? 'bash' : 'claw');
      if (d < 9 && Math.random() < dt * 1.3) return begin('dive');
      if (d > 5 && Math.random() < dt * 0.55) return begin('pull');
    }
    if (d > 2.4) {
      const quick = d > 8 || state.phase === 2;
      step(quick ? 3.7 : 2.1, dt);
      play(quick ? 'run' : 'walk', dt * 0.72);
      if (Math.sin(t * (quick ? 9 : 5)) > 0.98) sound('stomp', c);
    } else play('idle', dt);
  }
  function orbit(dt, t) {
    here(c);
    const up = state.mode === 'FIGHT' ? 1 : 0;
    for (const r of rocks) {
      r.m.visible = up > 0 || r.fly > 0;
      if (r.fly) {
        r.fly += dt;
        r.v.y -= 2.4 * dt;
        r.m.position.addScaledVector(r.v, dt);
        r.m.rotation.x += dt * 9;
        b.copy(r.m.position).add(o.root.position);
        if (!r.hit && b.distanceTo(a.copy(w.p).setY(w.p.y + 1.1)) < 0.75) {
          r.hit = true;
          g.damage(16);
          sound('punch', b);
        }
        if (r.fly > 2.2 || b.y < 0.1 || nav.blocked(b.x, b.z, 0.05)) {
          fx.emit(b, 3);
          fx.emit(b, 1);
          sound('crack', b);
          r.fly = 0;
          r.m.position.set(root.position.x, -1, root.position.z);
        }
        continue;
      }
      const q = t * 1.1 + (r.i * Math.PI) / 3, wide = 1.7 + 0.25 * Math.sin(t * 1.3 + r.i), k = 1 - Math.exp(-dt * 3);
      r.m.position.x += (root.position.x + Math.sin(q) * wide - r.m.position.x) * k;
      r.m.position.y += (1.9 + 0.5 * Math.sin(t * 1.7 + r.i * 2) - r.m.position.y) * k;
      r.m.position.z += (root.position.z + Math.cos(q) * wide - r.m.position.z) * k;
      r.m.rotation.set(t + r.i, t * 0.7, 0);
    }
  }
  // Four shots: the stone, the water breaking, the face, the whole of it.
  function wake() {
    state.mode = 'INTRO';
    const at = o.at;
    w.play({
      length: 10.4,
      update(t, dt, cam) {
        const rise = ease(clamp((t - 2.6) / 2.6, 0, 1)), lit = clamp((t - 4.6) / 0.5, 0, 1);
        root.visible = t > 2.2;
        root.position.y = lerp(-3.4, 0, rise);
        root.rotation.y = toward(w.p);
        play(t > 7.1 && t < 9 ? 'loom' : 'idle', dt);
        eyes.color.setRGB(1.6, 0.35, 3.6).multiplyScalar(lit * (t > 4.6 && t < 5.4 ? 2.4 : 1));
        if (w.crossed(t, dt, 0.1)) sound.cue('dread');
        for (const q of [0.9, 1.8]) if (w.crossed(t, dt, q)) sound.cue('heart');
        if (w.crossed(t, dt, 2.6)) sound('splash', here(c));
        for (const q of [3.1, 3.9, 4.7]) if (w.crossed(t, dt, q)) {
          sound('stomp', here(c));
          dust(5, 3);
        }
        if (w.crossed(t, dt, 5)) sound.cue('toll');
        if (w.crossed(t, dt, 7.1)) {
          sound('roar', here(c), 0.8);
          w.announce(...TITLE, 3);
        }
        root.updateMatrixWorld(true);
        const face = a.set(0, 0.07, -0.05).applyMatrix4(bones.Head.matrixWorld).clone(), dx = -Math.sin(root.rotation.y), dz = -Math.cos(root.rotation.y);
        if (t < 2.5) {
          cam.position.copy(at(lerp(3.4, 2.3, t / 2.5), arena.z - 1.6, 1.5));
          cam.lookAt(at(0, arena.z - 6.4, 0.9));
          cam.fov = 40;
        } else if (t < 4.7) {
          cam.position.copy(here(c)).add(b.set(dx * 5.2 + dz * 1.4, 0, dz * 5.2 - dx * 1.4)).setY(0.42);
          cam.lookAt(b.set(c.x, lerp(0.4, 1.8, rise), c.z));
          cam.fov = 46;
        } else if (t < 7) {
          const k = (t - 4.7) / 2.3;
          cam.position.copy(face).add(b.set(dx * lerp(1.9, 1.35, k) + dz * 0.3, -0.12, dz * lerp(1.9, 1.35, k) - dx * 0.3));
          cam.lookAt(face);
          cam.fov = 32;
        } else {
          const k = ease((t - 7) / 2.4);
          cam.position.copy(here(c)).add(b.set(dx * lerp(3.8, 6.2, k) - dz * 1.8, 0, dz * lerp(3.8, 6.2, k) + dx * 1.8)).setY(lerp(0.7, 1.3, k));
          cam.lookAt(b.set(c.x, 2.1, c.z));
          cam.fov = 54;
          if (t < 9) w.warp(b.set(c.x, 2.2, c.z), 2.8, 0.7 * Math.sin(((t - 7) / 2) * Math.PI), 'boss');
          if (t < 9) cam.position.y += Math.sin(t * 90) * 0.035;
        }
        cam.up.set(0, 1, 0);
        w.stage(b.copy(cam.position).lerp(here(c), 0.4).setY(2.9), 0xb58cff, t < 2.5 ? 10 : 24, 9);
      },
      done() {
        root.visible = true;
        root.position.y = 0;
        eyes.color.setRGB(1.6, 0.35, 3.6);
        state.mode = 'FIGHT';
        state.rest = 0.8;
      },
    });
  }
  const api = {
    state, root, reset, bones, scale: SCALE,
    get active() {
      return state.mode === 'FIGHT';
    },
    update(dt, t) {
      state.lag = damp(state.lag, state.hp, state.lag - state.hp > 1 ? 2.2 : 9, dt);
      bar.hidden = state.mode !== 'FIGHT';
      if (!bar.hidden) {
        label.textContent = TITLE.join(', ');
        fill.style.transform = `scaleX(${state.hp / LIFE})`;
        ghost.style.transform = `scaleX(${state.lag / LIFE})`;
      }
      if (state.mode === 'SLEEP' && Math.hypot(w.p.x - arena.x, w.p.z - arena.z) < 10.7) return wake();
      if (state.mode === 'FIGHT') fight(dt, t);
      if (state.mode === 'DYING') {
        state.u += dt;
        play('fall', state.u < 3 ? dt * 0.55 : 0);
        eyes.color.multiplyScalar(Math.exp(-dt * 1.4));
        skinOf.emissiveIntensity = Math.max(0.05, skinOf.emissiveIntensity - dt * 0.5);
        w.warp(here(c).setY(1), 3, 0.9 * Math.exp(-state.u * 1.2), 'boss');
        if (state.u > 3.4) state.mode = 'GONE';
      }
      if (state.mode === 'FIGHT' || rocks.some((r) => r.fly)) orbit(dt, t);
      else for (const r of rocks) r.m.visible = false;
      if (root.visible) root.updateMatrixWorld(true);
    },
    test(ray, max) {
      if (state.mode !== 'FIGHT') return null;
      let best = null;
      for (const [n, y, z, r, head] of [['Head', 0.08, -0.03, 0.15, true], ['Chest', 0.17, 0, 0.25], ['Hips', 0.05, 0, 0.21], ['LegL', -0.2, 0, 0.13], ['LegR', -0.2, 0, 0.13], ['ShinL', -0.18, 0, 0.11], ['ShinR', -0.18, 0, 0.11], ['ArmL', -0.14, 0, 0.11], ['ArmR', -0.14, 0, 0.11]]) {
        if (!bones[n]) continue;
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
      Object.assign(state, { mode: 'DYING', act: null, u: 0 });
      play('fall', 0, true);
      g.kills++;
      g.coins += 4000;
      sound('roar', here(c), 0.55);
      sound.cue('felled');
      w.announce('Star Extinguished', '+4,000 coins', 4.4);
      horde.pool.forEach((z) => z.active && z.hp > 0 && horde.fell(z));
    },
    get at() {
      return here(new T.Vector3());
    },
  };
  return api;
}
