import * as T from 'three';

// Dying is played out rather than announced. You fall, the world blinks out,
// and the camera leaves the body to the crowd that has gathered round it.
const { clamp, lerp, smoothstep } = T.MathUtils;
const ease = (x) => smoothstep(x, 0, 1);
const LAND = 0.72,
  LEAVE = 4.1;
// How far the lids are apart, against seconds after landing.
const lids = [[0, 1], [0.75, 1], [0.86, 0], [1.02, 0.9], [1.5, 0.75], [1.64, 0], [1.95, 0.72], [2.45, 0.5], [2.62, 0], [2.95, 0.42], [3.35, 0]];
export function deathScene(camera, nav, horde, sound, canvas) {
  document.body.insertAdjacentHTML('beforeend', '<div id="lids" hidden><i></i><i></i></div><div id="died" hidden><b>You died</b><span>R &nbsp; Restart</span></div>');
  const cover = document.getElementById('lids'),
    [upper, lower] = cover.children,
    card = document.getElementById('died');
  const from = new T.Vector3(),
    turn = new T.Quaternion(),
    ground = new T.Vector3(),
    flat = new T.Quaternion(),
    e = new T.Euler(0, 0, 0, 'YXZ'),
    eye = new T.Vector3(),
    ray = new T.Ray();
  let t = 0,
    fov = 60,
    yaw = 0,
    left = false,
    p,
    body,
    pull = 1;
  const api = {
    on: false,
    start(at, heading, actor, late = false) {
      api.on = true;
      p = at;
      body = actor;
      yaw = heading;
      // A bite in the car skips the fall; you are already on the asphalt.
      t = late ? LAND + 0.7 : 0;
      left = false;
      pull = 1;
      from.copy(camera.position);
      turn.copy(camera.quaternion);
      fov = camera.fov;
      ground.set(p.x - Math.cos(yaw) * 0.45, nav.floor(p.x, p.z) + 0.2, p.z + Math.sin(yaw) * 0.45);
      flat.setFromEuler(e.set(0.1, yaw + 0.35, 1.32));
      cover.hidden = false;
      card.hidden = true;
      body.root.visible = false;
      horde.surround(p, false);
      sound.cue('breath');
    },
    stop() {
      api.on = false;
      cover.hidden = card.hidden = true;
      canvas.style.filter = '';
    },
    // Returns the staging light for this moment.
    update(dt, stage) {
      const was = t;
      t += dt;
      if (was < LAND && t >= LAND) {
        sound.cue('thud');
        sound.cue('ring');
      }
      for (const at of [1.1, 2.1, 3.2]) if (was < at && t >= at) sound.cue('heart');
      if (was < LAND + 3.3 && t >= LAND + 3.3) horde.surround(p, true);
      if (t < LEAVE) {
        // Knees give, then the head bounces once on the ground.
        const k = Math.min(1, t / LAND),
          drop = k * k,
          bounce = t > LAND ? 0.07 * Math.abs(Math.sin((t - LAND) * 11)) * Math.exp(-(t - LAND) * 7) : 0;
        camera.position.lerpVectors(from, ground, ease(k));
        camera.position.y = lerp(from.y, ground.y, drop) + bounce;
        camera.quaternion.slerpQuaternions(turn, flat, ease(k * 0.95 + 0.05));
        camera.rotateZ(Math.sin(t * 1.3) * 0.025);
        camera.fov = lerp(fov, 68, k);
        stage(eye.copy(ground).setY(ground.y + 1.9), 0xb7c4d8, 5, 7);
      } else {
        if (!left) {
          left = true;
          body.root.visible = true;
          body.root.rotation.y = yaw;
          horde.surround(p, true);
        }
        body.play('death', dt);
        // Rise away from the body, slowly turning, until the crowd fills the frame.
        const u = t - LEAVE,
          k = 1 - Math.pow(1 - clamp(u / 7.5, 0, 1), 2.4),
          a = yaw + 2.5 + u * 0.075,
          high = lerp(1.15, 7.4, k),
          back = lerp(0.9, 4.6, k);
        eye.set(Math.sin(a) * back, high, Math.cos(a) * back);
        // Ceilings and walls shorten the move.
        const want = eye.length();
        ray.origin.copy(p).setY(p.y + 0.6);
        ray.direction.copy(eye).normalize();
        pull = Math.min(pull, clamp((nav.distance(ray, want + 0.5) - 0.4) / want, 0.18, 1));
        camera.position.copy(p).addScaledVector(eye, pull);
        camera.position.y += 0.3;
        camera.up.set(0, 1, 0);
        camera.lookAt(p.x, p.y + 0.25, p.z);
        camera.fov = 50;
        stage(eye.copy(p).setY(p.y + 3.4 * Math.min(1, pull + 0.3)), 0xffd9b0, 26 * ease(u / 1.2), 9);
        if (u > 2.6) card.hidden = false;
      }
      camera.updateProjectionMatrix();
      let open = 1;
      const s = t - LAND;
      if (t > LEAVE) open = ease((t - LEAVE) / 0.7);
      else
        for (let i = 1; i < lids.length; i++)
          if (s < lids[i][0]) {
            open = lerp(lids[i - 1][1], lids[i][1], ease((s - lids[i - 1][0]) / (lids[i][0] - lids[i - 1][0])));
            break;
          } else open = lids.at(-1)[1];
      if (s < 0) open = 1;
      const shut = (1 - open) * 56;
      upper.style.transform = `translateY(${shut - 100}%)`;
      lower.style.transform = `translateY(${100 - shut}%)`;
      const blur = t < LEAVE && s > 0 ? 1.2 + s * 1.1 : Math.max(0, 3 - (t - LEAVE) * 4) * (t > LEAVE);
      canvas.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px) saturate(${t < LEAVE ? 0.6 : 0.8})` : t > LEAVE ? 'saturate(.8)' : '';
    },
  };
  return api;
}
