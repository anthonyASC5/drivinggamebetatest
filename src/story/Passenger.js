import * as T from 'three';

// Now and then you are not alone in the car. You only notice once you are moving.
const { clamp, smoothstep, lerp } = T.MathUtils;
const ease = (x) => smoothstep(x, 0, 1);
const V = (x, y, z) => new T.Vector3(x, y, z);
const NOTICE = 3.6, LUNGE = 6.7, DOOM = 13.5;
export const CHANCE = 0.06;
export function passenger(scene, w, opening) {
  const { car, camera, sound } = w;
  let guest = null, roll = -1, t = 0, grabbed = -1, fired = -1, own = 'Audi', cruise = 0, name = '';
  const eye = V(0, 0, 0), aim = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), a = V(0, 0, 0), b = V(0, 0, 0), ray = new T.Ray();
  const local = (x, y, z) => car.root.localToWorld(V(x, y, z));
  // One roll each time you get in; the reveal waits for open road.
  function board() {
    roll = Math.random() < CHANCE ? 7 + Math.random() * 14 : -1;
  }
  const headroom = () => w.nav.distance(ray.set(local(0, 0.7, -car.dims.l - 0.4), V(0, 0, -1).applyQuaternion(car.root.quaternion)), 90);
  const api = {
    board,
    get due() {
      return roll;
    },
    set due(v) {
      roll = v;
    },
    // True when the scene should begin.
    tick(dt) {
      if (roll < 0) return false;
      if (Math.abs(car.state.speed) > 5) roll -= dt;
      if (roll > 0) return false;
      roll = 0;
      if (headroom() < 38) return false;
      roll = -1;
      return true;
    },
    get phase() {
      return fired >= 0 ? 'shot' : grabbed >= 0 ? (t - grabbed > 0.95 ? 'aim' : 'grab') : t > LUNGE + 0.5 ? 'gun' : 'ride';
    },
    begin() {
      if (!guest) {
        name = Math.random() < 0.5 ? 'woman' : 'medium';
        guest = w.make(name);
        guest.root.scale.setScalar(0.94);
      }
      car.root.add(guest.root);
      guest.detail(0);
      guest.root.visible = true;
      t = 0;
      grabbed = fired = -1;
      cruise = clamp(car.state.speed, 7, 11);
      // The cabin is the Audi's, so any other car borrows its shell for the scene.
      own = car.state.model;
      if (own !== 'Audi') car.switchCar('Audi');
      opening.board();
    },
    grab() {
      if (api.phase !== 'gun') return false;
      grabbed = t;
      sound.cue('cloth');
      return true;
    },
    shoot() {
      if (api.phase !== 'aim') return false;
      fired = t;
      opening.blast(V(0.4, 1.14, 0.05));
      return true;
    },
    // 'done' hands the wheel back; 'dead' means it got there first.
    update(dt) {
      const was = t;
      t += dt;
      const at = (x) => was < x && t >= x, stop = fired < 0 && t > LUNGE;
      // The car keeps to its lane, and brakes when things go wrong or road runs out.
      const clear = headroom(), goal = stop ? 0 : Math.min(cruise, Math.max(0, clear - 6) * 0.8);
      const speed = (car.state.speed += clamp(goal - car.state.speed, -dt * 9, dt * 4));
      car.pos.addScaledVector(a.set(0, 0, -1).applyQuaternion(car.root.quaternion), speed * dt);
      car.roll(speed * dt);
      if (at(0.2)) sound.cue('radio');
      for (const q of [1.9, 3.0, 4.4, 5.2, 5.9]) if (at(q)) sound.cue('heart');
      if (at(2.4) || at(5)) sound('rasp', local(0.4, 0.2, 0));
      if (at(NOTICE)) sound.cue('breath');
      if (at(LUNGE)) {
        sound('scream', local(0.4, 0.4, 0));
        sound.cue('slam');
      }
      if (stop && at(LUNGE + 0.1)) sound.cue('latch');
      const lunge = ease(clamp((t - LUNGE) / 0.22, 0, 1)), dead = fired >= 0 ? t - fired : -1, drop = dead >= 0 ? ease(clamp((dead - 0.05) / 0.7, 0, 1)) : 0;
      // Seated: hips on the cushion, knees forward, hands in its lap.
      guest.play('idle', dt * (t > LUNGE ? 2.2 : 0.35));
      const bone = guest.bones, set = (n, x, y = 0, z = 0) => bone[n]?.quaternion.setFromEuler(e.set(x, y, z));
      const shake = t > LUNGE && dead < 0 ? Math.sin(t * 23) * 0.05 : 0, stare = ease(clamp((t - 5.1) / 1.1, 0, 1));
      guest.root.position.set(0.37 - 0.1 * lunge + 0.14 * drop, -0.42 + 0.1 * lunge - 0.2 * drop, 0.2 - 0.03 * lunge);
      guest.root.rotation.set(0, 0.75 * lunge, -0.32 * drop);
      set('Hips', 0.1, 0, 0);
      set('Chest', -0.16 - 0.5 * lunge + shake + 0.7 * drop, 0.35 * lunge, 0.08 * Math.sin(t * 0.8) * (1 - lunge));
      set('Head', 0.28 * (1 - stare) + 0.35 * lunge + 0.6 * drop, 1.15 * stare * (1 - lunge * 0.6), 0.16 * Math.sin(t * 0.9) + 0.35 * lunge * Math.sin(t * 9));
      for (const [k, s] of [['L', -1], ['R', 1]]) {
        set('Leg' + k, 1.42, 0, s * 0.06);
        set('Shin' + k, -1.35);
        set('Arm' + k, lerp(0.5, 1.5 + 0.2 * Math.sin(t * 14 + s), lunge) * (1 - drop), 0, s * lerp(0.1, -0.2, lunge));
        set('Fore' + k, lerp(0.75, 0.35, lunge));
      }
      // The view: road, mirror, road, and then the seat beside you.
      const look = [[0, 0, -0.06], [1.6, -0.18, 0.12], [2.5, -0.02, -0.05], [NOTICE, -0.05, -0.08], [4.9, -1.28, -0.1], [LUNGE, -1.34, -0.08], [LUNGE + 0.18, -1.2, -0.12]];
      let i = 1;
      while (i < look.length - 1 && look[i][0] < t) i++;
      const [p, q] = [look[i - 1], look[i]], k = ease(clamp((t - p[0]) / (q[0] - p[0]), 0, 1));
      let yaw = lerp(p[1], q[1], k), pitch = lerp(p[2], q[2], k), roll_ = 0;
      eye.set(-0.37 - 0.16 * lunge * (dead < 0 ? 1 : 1 - drop), 1.13, 0.2);
      if (grabbed >= 0) {
        const f = t - grabbed, down = ease(clamp(f / 0.22, 0, 1)) * (1 - ease(clamp((f - 0.42) / 0.4, 0, 1)));
        pitch -= 0.62 * down;
        yaw += 0.5 * down;
      }
      const fear = t > LUNGE && dead < 0 ? 1 : 0.2;
      if (dead > 0.9) {
        const f = ease(clamp((dead - 0.9) / 0.8, 0, 1));
        yaw = lerp(yaw, 0, f);
        pitch = lerp(pitch, -0.08, f);
      }
      yaw += Math.sin(t * 37) * 0.012 * fear;
      pitch += Math.sin(t * 43) * 0.014 * fear + (dead >= 0 ? 0.13 * Math.exp(-dead * 7) : 0);
      roll_ = 0.05 * lunge * Math.sin(t * 5) * fear;
      eye.y += 0.004 * Math.sin(t * 9) * Math.min(1, speed / 6);
      camera.position.copy(car.root.localToWorld(b.copy(eye)));
      aim.setFromEuler(e.set(pitch, yaw, roll_));
      camera.quaternion.copy(car.root.quaternion).multiply(aim);
      camera.fov = lerp(66, 58, ease(clamp((t - 4.9) / 1.4, 0, 1)));
      camera.updateProjectionMatrix();
      opening.ride(dt, { eye, aim, grabbed: grabbed >= 0 ? t - grabbed : -1, dead });
      w.stage(car.root.localToWorld(b.set(0.02, 1.2, -0.35)), t > LUNGE ? 0xffa27a : 0x9fbcf0, (1.1 + 1.1 * ease(clamp((t - 4.6) / 0.8, 0, 1))) * (Math.sin(t * 31) > 0.95 ? 0.3 : 1), 3);
      if (fired < 0 && t > DOOM) return 'dead';
      return dead > 1.9 ? 'done' : '';
    },
    end() {
      if (guest) guest.root.removeFromParent();
      opening.alight();
      if (own !== 'Audi') car.switchCar(own);
      own = 'Audi';
    },
  };
  return api;
}
