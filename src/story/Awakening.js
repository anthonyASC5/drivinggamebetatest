import * as T from 'three';

// Room 704. You wake to pounding on the door, get up, and open it. What was
// outside lands on top of you, and the revolver is just out of reach.
const { clamp, lerp, smoothstep } = T.MathUtils;
const ease = (x) => smoothstep(x, 0, 1);
// Seconds, eye (x, y, z) and the point looked at, in the room's own metres.
const rise = [
  [0, 5.42, 0.86, 3.5, 4.5, 2.6, 3.7], [2.6, 5.42, 0.86, 3.5, 4.6, 2.5, 3.6], [4.0, 5.4, 0.88, 3.5, 3.3, 1.5, 1.6], [5.4, 5.34, 0.92, 3.5, 3.1, 1.15, 0.2],
  [6.5, 4.9, 1.16, 3.5, 3.1, 1.1, 0.2], [7.7, 4.2, 1.2, 2.85, 3.0, 0.7, 1.4], [8.9, 3.75, 1.5, 2.72, 3.1, 1.2, 0.1], [9.8, 3.45, 1.58, 2.55, 3.1, 1.3, 0.05],
];
const lids = [[0, 0], [1.5, 0], [1.9, 0.18], [2.4, 0.02], [3.0, 0.04], [3.5, 0.5], [3.85, 0.05], [4.2, 0.7], [4.4, 0.25], [4.8, 1]];
const pounds = [0.55, 0.85, 1.15, 2.2, 2.45, 2.7, 4.1, 4.35, 4.6, 6.2, 6.4, 6.6, 8.1, 8.35, 8.6, 9.6, 9.8];
const RISEN = 9.8,
  FALL = 1.15,
  LIMIT = 9.5;
function follow(track, t, out) {
  let i = 1;
  while (i < track.length - 1 && track[i][0] < t) i++;
  const a = track[i - 1], b = track[i], k = ease(clamp((t - a[0]) / (b[0] - a[0]), 0, 1));
  for (let j = 1; j < a.length; j++) out[j - 1] = lerp(a[j], b[j], k);
  return out;
}
export function awakening(scene, camera, hotel, make, sound, fx, sights, gun) {
  const cover = document.getElementById('lids'), [upper, lower] = cover.children;
  document.body.insertAdjacentHTML('beforeend', '<div id="struggle" hidden><b>X</b><i></i></div>');
  const meter = document.getElementById('struggle'), bar = meter.querySelector('i');
  const beast = make('medium');
  beast.detail(0);
  beast.root.visible = false;
  scene.add(beast.root);
  const loose = gun;
  loose.visible = false;
  scene.add(loose);
  const eye = new T.Vector3(), aim = new T.Vector3(), from = new T.Vector3(), turn = new T.Quaternion(), at = new T.Vector3(), pose = [0, 0, 0, 0, 0, 0];
  const room = hotel.home, HEIGHT = () => hotel.heightOf(7) + 0.012;
  const spot = (x, y, z, out = new T.Vector3()) => out.copy(room.spot(x, z)).setY(HEIGHT() + y);
  let t = 0, phase = 'off', strain = 0, shake = 0;
  const open = (k) => {
    const s = (1 - k) * 56;
    upper.style.transform = `translateY(${s - 100}%)`;
    lower.style.transform = `translateY(${100 - s}%)`;
  };
  const face = (x, z, tx, tz) => {
    spot(x, 0, z, beast.root.position);
    spot(tx, 0, tz, at);
    beast.root.rotation.y = Math.atan2(beast.root.position.x - at.x, beast.root.position.z - at.z);
  };
  const api = {
    get phase() {
      return phase;
    },
    get strain() {
      return strain;
    },
    // The bedside view: blinking awake, then on your feet.
    wake() {
      t = 0;
      phase = 'rise';
      cover.hidden = false;
      open(0);
      beast.root.visible = false;
      spot(2.64, 0.025, 2.42, loose.position);
      loose.rotation.set(0, 0.7, Math.PI / 2);
      loose.visible = true;
    },
    stop() {
      phase = 'off';
      cover.hidden = meter.hidden = true;
      beast.root.visible = loose.visible = false;
    },
    // The door opens on you.
    ambush() {
      t = strain = 0;
      phase = 'burst';
      from.copy(camera.position);
      turn.copy(camera.quaternion);
      beast.root.visible = true;
      sound('scream', room.door.p);
      sound.cue('slam');
    },
    struggle() {
      if (phase !== 'pinned') return;
      strain = Math.min(1, strain + 0.105);
      shake = 0.5;
      if (strain === 1) {
        phase = 'armed';
        t = 0;
        meter.hidden = true;
        loose.visible = false;
        sound.cue('magIn');
        return true;
      }
    },
    fire() {
      if (phase !== 'armed' || t < 0.35) return false;
      phase = 'shot';
      t = 0;
      return true;
    },
    // Returns 'stand', 'over', 'dead', or nothing while it plays.
    update(dt, stage) {
      const was = t;
      t += dt;
      shake = Math.max(0, shake - dt * 2);
      if (phase === 'rise') {
        for (const [i, p] of pounds.entries())
          if (was < p && t >= p) {
            sound.cue(i % 3 === 2 ? 'slam' : 'thud');
            room.door.jolt = 1;
          }
        for (const p of [1.9, 5.2]) if (was < p && t >= p) sound.cue('breath');
        if (was < 6.6 && t >= 6.6) sound.cue('cloth');
        follow(rise, t, pose);
        spot(pose[0], pose[1] + Math.sin(t * 1.6) * 0.006, pose[2], camera.position);
        spot(pose[3], pose[4], pose[5], aim);
        camera.up.set(0, 1, 0);
        camera.lookAt(aim);
        camera.rotateZ(0.55 * (1 - ease((t - 4.6) / 2.4)));
        camera.fov = lerp(60, 72, ease(t / 8));
        let k = 1;
        for (let i = 1; i < lids.length; i++)
          if (t < lids[i][0]) {
            k = lerp(lids[i - 1][1], lids[i][1], ease((t - lids[i - 1][0]) / (lids[i][0] - lids[i - 1][0])));
            break;
          }
        open(k);
        stage(spot(3.5, 2.3, 3.4, eye), 0xffc896, 3, 7);
        camera.updateProjectionMatrix();
        if (t >= RISEN) {
          cover.hidden = true;
          phase = 'ready';
          return 'stand';
        }
        return;
      }
      // Light from beside your own head once you are down, so its face can be seen.
      const low = phase === 'burst' ? ease((t - 0.5) / 0.6) : phase === 'shot' ? 1 - ease((t - 0.6) / 1.4) : 1;
      stage(spot(lerp(3.0, 3.45, low), lerp(1.9, 0.75, low), lerp(2.6, 2.75, low), eye), 0xffe0c0, 7 - low * 3.4, 6);
      if (phase === 'burst') {
        // It hits you chest-high; the ceiling swings past and the floor arrives.
        const k = clamp((t - 0.22) / (FALL - 0.22), 0, 1);
        face(3.1, lerp(-0.35, 1.62, ease(clamp(t / 0.8, 0, 1))), 3.15, 4);
        beast.play(t < 0.75 ? 'lunge' : 'feast', dt);
        spot(3.12, lerp(1.58, 0.3, k * k), lerp(1.9, 2.42, ease(k)), eye);
        camera.position.lerpVectors(from, eye, ease(clamp(t / 0.35, 0, 1)));
        aim.copy(beast.root.position).setY(HEIGHT() + lerp(1.5, 0.95, k));
        camera.up.set(Math.sin(k * 3) * 0.35, 1, 0);
        camera.lookAt(aim);
        if (was < 0.95 && t >= 0.95) {
          sound.cue('thud');
          sound.cue('ring');
          shake = 1;
        }
        if (t >= FALL + 0.25) {
          phase = 'pinned';
          t = 0;
          meter.hidden = false;
        }
      } else if (phase === 'pinned' || phase === 'armed') {
        // Face to face. The free hand strains sideways for the gun.
        const wild = Math.sin(t * 9.3) * 0.02 + shake * 0.03 * Math.sin(t * 47), press = phase === 'pinned' ? ease(t / LIMIT) : 0.4;
        face(3.1 + wild, 1.72 + press * 0.1, 3.15, 4);
        beast.play('feast', dt * (1.2 + press * 0.7));
        spot(3.12 + wild * 0.6, 0.3 + 0.012 * Math.sin(t * 5), 2.42, camera.position);
        const glance = phase === 'pinned' ? 0.24 + 0.34 * strain + 0.1 * Math.sin(t * 1.7) : 0.24 * (1 - ease(t / 0.4));
        aim.copy(beast.root.position).setY(HEIGHT() + 1.12).lerp(loose.position, glance);
        camera.up.set(0.1 * Math.sin(t * 2.1), 1, 0);
        camera.lookAt(aim);
        if (phase === 'pinned') {
          strain = Math.max(0, strain - dt * 0.13);
          bar.style.transform = `scaleX(${strain})`;
          sights.stretch(camera, loose.position, 0.35 + strain * 0.65, dt);
          if (Math.floor(was / 1.35) !== Math.floor(t / 1.35)) {
            sound(Math.random() < 0.5 ? 'snarl' : 'gnaw', camera.position);
            sound.cue('heart');
          }
          if (t > LIMIT) {
            phase = 'lost';
            meter.hidden = true;
            return 'dead';
          }
        } else {
          sights.present(camera, dt);
          if (t > 5) return (phase = 'lost'), 'dead';
        }
      } else if (phase === 'shot') {
        // It goes over backwards; you get your feet under you.
        const k = ease(clamp((t - 0.7) / 1.5, 0, 1));
        face(3.1, lerp(1.7, 0.75, ease(clamp(t / 0.55, 0, 1))), 3.15, 4);
        beast.play('fall', dt);
        spot(lerp(3.12, 3.3, k), lerp(0.3, 1.58, k), lerp(2.42, 2.5, k), camera.position);
        aim.copy(beast.root.position).setY(HEIGHT() + lerp(0.8, 0.9, k));
        camera.up.set(0, 1, 0);
        camera.lookAt(aim);
        sights.present(camera, dt, Math.max(0, 0.6 - t * 1.6));
        if (t > 2.3) {
          phase = 'done';
          return 'over';
        }
      }
      camera.fov = 72;
      camera.updateProjectionMatrix();
    },
    // It stays where it fell for as long as you are on this storey.
    get corpse() {
      return beast.root;
    },
    done() {
      phase = 'done';
      meter.hidden = cover.hidden = true;
      loose.visible = false;
      face(3.1, 0.75, 3.15, 4);
      beast.root.visible = true;
      beast.play('fall', 2);
    },
  };
  return api;
}
