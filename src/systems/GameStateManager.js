import { ironSights } from '../weapons/IronSights.js';
import { desertEagle } from '../weapons/DesertEagle.js';
import * as T from 'three';
import { actors } from '../player/PlayerAnimations.js';
import { audio } from './AudioManager.js';
import { navigation } from './NavigationGrid.js';
import { zombies } from '../zombies/ZombieManager.js';
import { effects } from '../weapons/WeaponEffects.js';
import { rifle } from '../weapons/AK47.js';
import { combatHUD } from '../ui/CombatHUD.js';

const V = T.Vector3,
  clamp = T.MathUtils.clamp,
  smooth = (x) => T.MathUtils.smoothstep(x, 0, 1);
export async function survival(scene, camera, car, world, s, keys, panel, canvas) {
  const make = await actors(),
    player = make(0),
    body = player.root,
    p = body.position,
    hand = body.getObjectByName('HandR'),
    weapons = [rifle(hand), desertEagle(hand)];
  const sights = ironSights(scene);
  let gun = weapons[0],
    zoom = 0,
    viewGun;
  function lowerWeapon() {
    document.body.classList.remove('sighting');
    if (g.mode === 'AIMING') g.mode = 'ON_FOOT';
  }
  const fx = effects(scene, gun),
    nav = navigation(world, car),
    sound = audio(scene, camera),
    hud = combatHUD();
  scene.add(body);
  body.visible = false;
  const initial = {
    mode: 'DRIVING',
    hp: 100,
    kills: 0,
    weapon: 'AK-47',
    otherMag: 7,
    otherReserve: 35,
    mag: 30,
    reserve: 120,
    noise: 0,
    hit: 0,
    hurt: 0,
    shake: 0,
    reload: 0,
    message: 0,
    moving: false,
  };
  const g = {
    ...initial,
    p,
    damage(n) {
      if (!foot() || g.hurt > 0) return;
      g.hp = Math.max(0, g.hp - n);
      g.hurt = 0.43;
      if (!g.hp) {
        g.mode = 'DEAD';
        release();
      }
    },
  };
  const horde = zombies(scene, camera, make, nav, car, s, sound, fx, g, world.corners);
  function startStreet() {
    horde.reset();
    horde.start(car.pos);
  }
  startStreet();
  const keyLight = new T.PointLight(0xffb181, 0, 5);
  const flashlight = new T.SpotLight(0xfff0d5, 0, 23, 0.54, 0.64, 2);
  scene.add(keyLight, flashlight, flashlight.target);
  function prepare() {
    const bay = document.body.dataset.screen === 'garage';
    keyLight.intensity = bay ? 33 : 0;
    keyLight.color.set(bay ? 0xe2eeff : 0xffb181);
    keyLight.distance = bay ? 9 : 5;
    if (bay) {
      keyLight.position.lerpVectors(car.pos, camera.position, 0.56);
      keyLight.position.y += 1.05;
    }
    const indoors = p.x < -16 && p.x > -41 && Math.abs(p.z - 88) < 12;
    flashlight.intensity = foot() ? (indoors ? 8 : 58) : 0;
    flashlight.angle = indoors ? 0.335 : 0.54;
    if (foot()) {
      flashlight.position.copy(p);
      flashlight.position.y += 1.52;
      flashlight.target.position.set(0, 0, -9).applyQuaternion(camera.quaternion).add(camera.position);
    }
    world.motelLights(foot() ? p : car.pos, time);
    horde.prepare();
  }
  let rainAt = 0,
    sirenAt = 6,
    thunderAt = 14;
  let yaw = 0,
    pitch = -0.08,
    side = 1,
    vy = 0,
    height = 0,
    trans = 0,
    trigger = false,
    pendingShot = false,
    delay = 0,
    steps = 0,
    time = 0,
    door,
    kick = 0;
  const foot = () => g.mode === 'ON_FOOT' || g.mode === 'AIMING';
  const at = (x, z = 0) => new V(x, 0, z).applyQuaternion(car.root.quaternion).add(car.pos);
  const near = () => foot() && p.distanceTo(at(-0.97)) <= 2.5;
  const view = new V(),
    anchor = new V(),
    start = new V(),
    end = new V(),
    rot = new T.Quaternion(),
    endRot = new T.Quaternion(),
    ray = new T.Ray(),
    caster = new T.Raycaster(),
    aim = new T.Vector2();
  let fov, finalFov;
  function release() {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    trigger = pendingShot = false;
    lowerWeapon();
    zoom = 0;
    if (sights.rig.visible) {
      sights.rig.visible = false;
      body.visible = true;
      if (foot() || g.mode === 'DEAD') follow(1);
    }
  }
  function mount() {
    const exiting = g.mode === 'DRIVING';
    if (!exiting && !near()) return;
    if (exiting && Math.abs(car.state.speed) * 3.6 >= 5) {
      g.message = 1.6;
      return;
    }
    let out = at(-1.83, 0.19);
    if (exiting && nav.blocked(out.x, out.z)) {
      out = at(-1.5, 0.8);
      if (nav.blocked(out.x, out.z)) return;
    }
    if (!door) {
      const mesh = car.root.getObjectByName('DriverDoor');
      if (mesh) {
        door = new T.Group();
        door.position.set(-0.88, 0.68, -0.73);
        mesh.parent.add(door);
        door.attach(mesh);
      }
    }
    release();
    keys.clear();
    g.reload = 0;
    g.moving = false;
    car.state.flare = 0;
    car.state.speed = 0;
    car.update(0, keys);
    vy = height = 0;
    trans = 0;
    start.copy(camera.position);
    rot.copy(camera.quaternion);
    fov = camera.fov;
    if (exiting) {
      view.copy(camera.position);
      yaw = car.state.yaw;
      pitch = -0.083;
      side = 1;
      p.copy(out);
      end.copy(out);
      body.rotation.y = yaw;
      g.mode = 'EXITING_VEHICLE';
      captureMouse();
    } else {
      end.copy(p);
      g.mode = 'ENTERING_VEHICLE';
      car.follow(0, true, s.fov);
      endRot.copy(camera.quaternion);
      finalFov = camera.fov;
      view.copy(camera.position);
    }
    sound('door', car.pos);
  }
  const pistol = () => gun === weapons[1];
  const capacity = () => (pistol() ? 7 : 30);
  function equip(index) {
    if (weapons[index] === gun) return;
    gun.visible = false;
    gun = weapons[index];
    gun.visible = true;
    g.weapon = index ? 'Desert Eagle' : 'AK-47';
    [g.mag, g.otherMag] = [g.otherMag, g.mag];
    [g.reserve, g.otherReserve] = [g.otherReserve, g.reserve];
    trigger = pendingShot = false;
    g.reload = kick = 0;
    delay = 0.2;
    sound('reload', p);
  }
  function reload() {
    if (!g.reload && g.mag < capacity() && g.reserve) {
      pendingShot = false;
      g.reload = 1.7;
      sound('reload', p);
    }
  }
  function command(k) {
    if (k === 'KeyX') {
      mount();
      return;
    }
    if (g.mode === 'DEAD' && k === 'KeyR') {
      keys.clear();
      equip(0);
      Object.assign(g, initial);
      body.visible = false;
      car.reset();
      startStreet();
      return;
    }
    if (!foot()) return;
    if (k === 'Digit1' || k === 'Digit2') equip(k === 'Digit2' ? 1 : 0);
    if (k === 'KeyV') side *= -1;
    if (k === 'KeyR') reload();
    if (k === 'Space' && height <= 0) vy = 5.3;
  }
  let mouseReleased = false;
  function captureMouse() {
    mouseReleased = false;
    if (!document.pointerLockElement) canvas.requestPointerLock?.()?.catch(() => {});
  }
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement) {
      mouseReleased = true;
      lowerWeapon();
      trigger = pendingShot = false;
    } else if ((!foot() && g.mode !== 'EXITING_VEHICLE') || document.body.dataset.screen || !panel.hidden)
      document.exitPointerLock();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (document.body.dataset.screen || !panel.hidden) return;
    if (foot() && !document.pointerLockElement) {
      canvas.setPointerCapture(e.pointerId);
      captureMouse();
    }
  });
  // Mouse events also fire for additional buttons during a captured drag.
  canvas.addEventListener('mousedown', (e) => {
    if (document.body.dataset.screen || !panel.hidden) return;
    if (e.button === 2) {
      if (foot()) {
        g.mode = 'AIMING';
        document.body.classList.add('sighting');
      }
    }
    if (e.button === 0 && foot()) {
      // Keep short clicks that begin and end between two rendered frames.
      pendingShot = delay <= 0 && !g.reload;
      trigger = !pistol();
    }
  });
  addEventListener('mouseup', (e) => {
    if (!e.button) trigger = false;
    if (e.button === 2) {
      lowerWeapon();
    }
  });
  addEventListener('blur', release);
  canvas.addEventListener('pointercancel', release);
  document.addEventListener('mousemove', (e) => {
    if (!mouseReleased && foot() && !document.body.dataset.screen && panel.hidden && e.target === canvas) {
      yaw -= e.movementX * 0.004;
      pitch = clamp(pitch - e.movementY * 0.003, -0.95, 0.85);
    }
  });
  function follow(dt, mix = 1) {
    const aiming = g.mode === 'AIMING';
    q.setFromEuler(euler.set(pitch, yaw, 0, 'YXZ'));
    anchor.copy(p);
    zoom = clamp(zoom + (aiming ? 1 : -1) * dt * 5.5, 0, 1);
    const blend = smooth(zoom);
    anchor.y += 1.46 + blend * 0.14;
    dest.set(side * 0.7, 0.19, 2.68).applyQuaternion(q);
    ray.set(anchor, tmp.copy(dest).normalize());
    let limit = nav.distance(ray, dest.length() + 0.2);
    if (car.pos.distanceTo(p) < 6) {
      localRay.copy(ray).applyMatrix4(inverse.copy(car.root.matrixWorld).invert());
      if (localRay.intersectBox(carBounds, tmp)) limit = Math.min(limit, tmp.distanceTo(localRay.origin));
    }
    dest.setLength(Math.max(0.36, limit - 0.16)).add(anchor);
    dest.y = Math.max(nav.floor(dest.x, dest.z) + 0.35, dest.y);
    camera.position.lerpVectors(view, dest, 1 - Math.exp(-15 * dt));
    if (camera.position.distanceTo(anchor) > limit) camera.position.copy(dest);
    view.copy(camera.position);
    camera.position.lerp(anchor, blend);
    camera.quaternion.copy(q);
    const firstPerson = blend > 0.77;
    if (foot()) body.visible = !firstPerson;
    if (firstPerson) viewGun = sights.pose(camera, pistol(), kick, g.reload, (blend - 0.77) / 0.23);
    else sights.rig.visible = false;
    camera.fov = T.MathUtils.lerp(75, pistol() ? 46 : 41, blend);
    if (mix < 1) {
      camera.position.lerp(start, 1 - mix);
      camera.quaternion.slerp(rot, 1 - mix);
      camera.fov = T.MathUtils.lerp(fov, 75, mix);
    }
    camera.updateProjectionMatrix();
  }
  const dest = new V(),
    q = new T.Quaternion(),
    euler = new T.Euler(),
    tmp = new V(),
    localRay = new T.Ray(),
    inverse = new T.Matrix4(),
    carBounds = new T.Box3(new V(-1, 0, -2.3), new V(1, 1.23, 2.3));
  function shoot() {
    delay = pistol() ? 0.39 : 60 / s.rpm;
    pendingShot = false;
    if (!g.mag) {
      sound('click', p);
      delay = 0.38;
      return;
    }
    g.mag--;
    g.noise = pistol() ? 2.4 : 1.35;
    kick = pistol() ? 0.6 : 0.064;
    sound(pistol() ? 'eagle' : 'shot', p);
    fx.fire(sights.rig.visible ? viewGun : gun, pistol());
    camera.updateMatrixWorld();
    const spread = (g.mode === 'AIMING' ? 0.002 : 0.025) + (g.moving ? 0.024 : 0);
    aim.set((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread);
    caster.setFromCamera(aim, camera);
    caster.far = nav.distance(caster.ray, 125);
    // Reject shots which miss the vehicle before testing the detailed mesh.
    localRay.copy(caster.ray).applyMatrix4(inverse.copy(car.root.matrixWorld).invert());
    const hit = localRay.intersectsBox(carBounds)
      ? caster.intersectObject(car.root, true).find((h) => h.object.visible && !h.object.material.transparent)
      : null;
    horde.shoot(caster.ray, hit?.distance ?? caster.far, pistol() ? 105 : s.damage);
    pitch = Math.min(0.85, pitch + (pistol() ? 0.116 : 0.008));
  }
  function walk(dt) {
    let x = +keys.has('KeyD') - keys.has('KeyA'),
      z = +keys.has('KeyS') - keys.has('KeyW'),
      aiming = g.mode === 'AIMING',
      fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const speed = aiming ? 1.65 : fast ? 6.6 : z < 0 ? 3.85 : 2.6;
    g.moving = !!(x || z);
    body.rotation.y = yaw;
    tmp
      .set(x, 0, z)
      .normalize()
      .applyQuaternion(body.quaternion)
      .multiplyScalar(speed * dt);
    nav.move(p, tmp.x, tmp.z);
    vy -= 15 * dt;
    height = Math.max(0, height + vy * dt);
    if (!height) vy = 0;
    p.y = height + nav.floor(p.x, p.z);
    if (g.moving && !height && (steps -= dt) <= 0) {
      steps = 1.55 / speed;
      sound('step', p);
    }
    if (g.reload > 0 && (g.reload -= dt) <= 0) {
      let a = Math.min(capacity() - g.mag, g.reserve);
      g.mag += a;
      g.reserve -= a;
      g.reload = 0;
      sound('reload', p);
    }
    kick *= Math.exp(-dt * 11);
    gun.rotation.x = pitch + kick + (aiming ? 0.082 : -0.27) + Math.sin(time * 5) * 0.013;
    gun.rotation.y = (aiming ? 0.015 : 0.52) + Math.sin(time * 2) * 0.018;
    const pose =
      g.hurt > 0.18
        ? 'hit'
        : g.reload
          ? 'reload'
          : height
            ? 'jump'
            : g.moving
              ? z > 0
                ? 'back'
                : x
                  ? x > 0
                    ? 'right'
                    : 'left'
                  : fast
                    ? 'sprint'
                    : aiming
                      ? 'walk'
                      : 'run'
              : (trigger || kick > 0.08) && delay > 0
                ? 'fire'
                : aiming
                  ? 'aim'
                  : 'rifleIdle';
    player.play(pose, dt);
    follow(dt);
    if ((pendingShot || trigger) && delay <= 0 && !g.reload) shoot();
  }
  function transition(dt) {
    trans = Math.min(1, trans + dt / 1.38);
    const exiting = g.mode === 'EXITING_VEHICLE',
      u = exiting ? trans : 1 - trans,
      m = smooth((u - 0.26) / 0.49);
    if (door) {
      const lift = Math.min(smooth(trans / 0.31), smooth((1 - trans) / 0.27));
      door.rotation.x = -lift * 1.23;
      door.rotation.y = -lift * 0.32;
    }
    body.visible = u > 0.29;
    body.rotation.y = car.state.yaw + Math.sin(m * Math.PI) * 1.3;
    p.lerpVectors(at(-0.46, 0.1), end, m);
    p.y = nav.floor(p.x, p.z) - 0.43 * (1 - smooth(m * 2));
    player.play('walk', dt);
    const k = smooth(trans);
    if (exiting) follow(dt, k);
    else {
      camera.position.lerpVectors(start, view, k);
      camera.quaternion.slerpQuaternions(rot, endRot, k);
      camera.fov = T.MathUtils.lerp(fov, finalFov, k);
      camera.updateProjectionMatrix();
    }
    if (trans === 1) {
      g.mode = exiting ? 'ON_FOOT' : 'DRIVING';
      body.visible = exiting;
      sound('door', p);
    }
  }
  function update(dt) {
    time += dt;
    delay -= dt;
    for (const k of ['hit', 'noise', 'message', 'hurt', 'shake']) g[k] = Math.max(0, g[k] - dt);
    if (g.mode === 'DRIVING') {
      const wasHit = car.state.hit,
        speed = Math.abs(car.state.speed),
        flare = car.state.flare;
      car.update(dt, keys);
      if (!wasHit && car.state.hit && speed > 3) sound('impact', car.pos);
      if (!flare && car.state.flare) sound('pop', car.pos);
      car.follow(dt, false, s.fov);
    } else if (foot()) walk(dt);
    else if (g.mode === 'DEAD') player.play('death', dt);
    else transition(dt);
    if (g.mode === 'DRIVING' && g.shake) camera.position.y += Math.sin(time * 117) * g.shake * 0.19;
    const target = foot() || g.mode === 'DEAD' ? p : car.pos;
    horde.update(dt, target, !foot());
    fx.update(dt);
    scene.userData.target = target;
    if (s.rain && time >= rainAt) {
      sound('rain', target);
      rainAt = time + 2.6;
    }
    if (time >= sirenAt) {
      sound('siren', world.beacon.position);
      sirenAt = time + 18;
    }
    if (s.storm && time >= thunderAt) {
      sound('thunder', target);
      thunderAt += 19;
    }
  }
  return {
    g,
    prepare,
    startStreet,
    command,
    update,
    release,
    draw(drawHud) {
      sound.engine(car.state, g.mode === 'DRIVING' && panel.hidden && !document.body.dataset.screen);
      drawHud(g.mode === 'DRIVING' ? car : { pos: p, state: { speed: 0, yaw } });
      hud(g, horde.pool, near());
    },
    text() {
      return {
        ...g,
        yaw,
        pitch,
        near: near(),
        view: sights.rig.visible ? 'iron sights' : foot() ? 'third person' : g.mode,
        zoom,
        fov: camera.fov,
        enemies: horde.pool
          .filter((z) => z.active)
          .map((z) => [z.p.x, z.p.z, z.hp, z.state, z.variant.name, z.p.y, z.room]),
      };
    },
    sound,
  };
}
