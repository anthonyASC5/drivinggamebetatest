import * as T from 'three';

// At the park gates: someone comes running out of the dark with two of them
// close behind her, begs for help, and hides behind the pillar while you fight.
const { clamp, lerp, smoothstep } = T.MathUtils;
const ease = (x) => smoothstep(x, 0, 1);
const RUN = 3.5,
  END = 10.4;
const lines = [
  [1.1, 'Gina', 'Help! Somebody, please!'],
  [3.9, 'Gina', 'I’m Gina. Please, you have to help me.'],
  [6.0, 'Gina', 'It’s by the fountain. Three eyes, taller than the lamps.'],
  [8.3, 'Gina', 'They’re right behind me. Don’t let it get out!'],
];
export function rescue(scene, camera, make, nav, sound) {
  const gina = make('gina'), hunters = [make('scary'), make('fast')];
  for (const o of [gina, ...hunters]) {
    o.root.visible = false;
    scene.add(o.root);
  }
  document.body.insertAdjacentHTML('beforeend', '<div id="subtitle" hidden></div>');
  const words = document.getElementById('subtitle');
  const dir = new T.Vector3(), start = new T.Vector3(), stop = new T.Vector3(), side = new T.Vector3(), hide = new T.Vector3(), from = new T.Vector3(), turn = new T.Quaternion(), eye = new T.Vector3(), look = new T.Vector3(), q = new T.Quaternion(), m = new T.Matrix4(), up = new T.Vector3(0, 1, 0);
  let t = 0, seen = false, mode = 'off', saved = false, fov = 75;
  const place = (o, p, tx, tz) => {
    o.root.position.set(p.x, nav.floor(p.x, p.z), p.z);
    o.root.rotation.y = Math.atan2(p.x - tx, p.z - tz);
  };
  const say = (text) => {
    words.hidden = !text;
    words.textContent = text || '';
  };
  const clear = (a, b) => {
    for (let i = 0; i <= 12; i++) if (nav.blocked(lerp(a.x, b.x, i / 12), lerp(a.z, b.z, i / 12), 0.3)) return false;
    return true;
  };
  return {
    gina,
    get seen() {
      return seen;
    },
    get t() {
      return t;
    },
    say,
    reset(fresh) {
      if (fresh) {
        seen = saved = false;
        gina.root.visible = false;
        mode = 'off';
      }
      for (const o of hunters) o.root.visible = false;
      say('');
    },
    // Begin when the player steps through a gate. The fountain gives the way in.
    begin(p, park) {
      seen = true;
      t = 0;
      from.copy(camera.position);
      turn.copy(camera.quaternion);
      fov = camera.fov;
      dir.set(park.x - p.x, 0, park.z - p.z).normalize();
      // Try a few bearings until one gives her a clear path to you.
      let long = 0;
      const bearing = dir.clone(), best = dir.clone();
      for (const a of [0, 0.2, -0.2, 0.4, -0.4, 0.65, -0.65]) {
        dir.copy(bearing).applyAxisAngle(up, a);
        stop.copy(p).addScaledVector(dir, 2.3);
        for (const r of [17, 13, 9]) {
          start.copy(p).addScaledVector(dir, r);
          if (r > long && clear(start, stop)) {
            long = r;
            best.copy(dir);
          }
        }
      }
      dir.copy(best);
      stop.copy(p).addScaledVector(dir, 2.3);
      start.copy(p).addScaledVector(dir, long || 9);
      side.set(-dir.z, 0, dir.x);
      hide.copy(p).addScaledVector(dir, -2.4).addScaledVector(side, 1.6);
      for (const o of [gina, ...hunters]) o.root.visible = true;
      mode = 'scene';
      sound('scream', start);
      sound.cue('dread');
    },
    skip() {
      if (t < END - 0.5) t = END - 0.5;
    },
    // Where the two pursuers stand when play resumes.
    get pursuers() {
      return hunters.map((o, i) => ({ kind: i ? 'fast' : 'scary', x: o.root.position.x, z: o.root.position.z }));
    },
    update(dt, p, stage) {
      const was = t;
      t += dt;
      for (const [at, who, text] of lines) if (was < at && t >= at) say(who + ' · ' + text);
      const k = clamp(t / RUN, 0, 1), g = gina.root.position;
      look.lerpVectors(start, stop, k);
      if (t < RUN) {
        look.addScaledVector(side, Math.sin(k * 7) * 0.35 * (1 - k));
        place(gina, look, stop.x + dir.x * -2, stop.z + dir.z * -2);
        gina.play('flee', dt);
        if (Math.floor(was * 4) !== Math.floor(t * 4)) sound('step', g);
      } else if (t < 9.3) {
        place(gina, stop, p.x, p.z);
        gina.play('plead', dt);
        gina.watch(camera.position, dt, 9, 0.7);
      } else {
        // Past your shoulder and behind the gate pillar.
        const u = ease((t - 9.3) / (END - 9.3));
        eye.lerpVectors(stop, hide, u).addScaledVector(side, Math.sin(u * Math.PI) * 0.7);
        place(gina, eye, hide.x, hide.z);
        gina.play('flee', dt);
      }
      hunters.forEach((o, i) => {
        // They fall behind, then break into the open as she finishes.
        const u = clamp((t - 0.7 - i * 0.5) / 9.4, 0, 1), far = lerp(1.35, 0.5, ease(u));
        eye.copy(stop).lerp(start, far).addScaledVector(side, i ? 1.3 : -1.1);
        if (nav.blocked(eye.x, eye.z, 0.25)) eye.addScaledVector(side, i ? -1.2 : 1);
        place(o, eye, p.x, p.z);
        o.detail(1);
        o.play(i ? 'walk' : 'loom', dt);
      });
      if (was < 5.3 && t >= 5.3) sound('roar', start, 0.7);
      if (was < 8.0 && t >= 8.0) sound('snarl', hunters[0].root.position);
      // Low tracking shot as she runs, then over your own shoulder to her face.
      const arrive = ease((t - RUN + 0.9) / 1.3), out = ease((t - 9.2) / 1.1);
      eye.copy(p).setY(p.y + 1.58);
      const low = look.copy(p).addScaledVector(dir, 4.4).addScaledVector(side, 1.9);
      low.y = p.y + 0.75;
      if (nav.blocked(low.x, low.z, 0.2)) low.addScaledVector(side, -1.9);
      const first = ease(t / 0.9);
      camera.position.lerpVectors(from, low, first).lerp(eye, arrive);
      look.copy(g).setY(g.y + lerp(1.05, 1.42, arrive));
      if (out > 0) look.lerp(hunters[0].root.position.clone().setY(p.y + 1.3), out);
      m.lookAt(camera.position, look, up);
      q.setFromRotationMatrix(m);
      camera.quaternion.slerpQuaternions(turn, q, first);
      camera.rotateZ(Math.sin(t * 1.4) * 0.01);
      camera.fov = lerp(lerp(fov, 44, first), lerp(50, 75, out), arrive);
      camera.updateProjectionMatrix();
      eye.copy(g).addScaledVector(dir, -1.2).setY(p.y + 2.5);
      stage(eye, 0xffd6ae, 10, 9);
      if (t < END) return false;
      say('');
      for (const o of hunters) o.root.visible = false;
      mode = 'hiding';
      return true;
    },
    // Out of the scene she crouches by the pillar until the boss is dead.
    live(dt, eyeAt, won) {
      if (mode !== 'hiding' || gina.root.position.distanceToSquared(eyeAt) > 1600) return;
      saved = won;
      gina.play(saved ? 'stand' : 'cower', dt);
      if (saved) gina.watch(eyeAt, dt, 9);
    },
    near: (p) => mode === 'hiding' && gina.root.position.distanceTo(p) < 2.3,
  };
}
