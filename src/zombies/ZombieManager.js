import { canvasMap } from '../world.js';
import * as T from 'three';
const V = T.Vector3;
export function zombies(scene, camera, make, nav, car, s, sound, fx, game, corners) {
  const variants = [
    { name: 'Walker', speed: 1.18, width: 1.13, height: 1.02 },
    { name: 'Runner', speed: 4.38, width: 0.91, height: 0.97 },
    { name: 'Screamer', speed: 2.85, width: 0.84, height: 1.04 },
  ];
  const matrix = new T.Matrix4(),
    frustum = new T.Frustum(),
    visible = [];
  function decals(blood) {
    const map = canvasMap(128, 128, (c) => {
      if (blood) {
        for (let i = 0; i < 260; i++) {
          const a = Math.random() * 6.28,
            r = Math.random() * 55;
          c.fillStyle = i % 3 ? '#701017' : '#490308';
          c.beginPath();
          c.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r * 0.82, Math.random() * (r > 32 ? 2 : 11), 0, 7);
          c.fill();
        }
      } else {
        const shade = c.createRadialGradient(64, 64, 9, 64, 64, 64);
        shade.addColorStop(0, '#000e');
        shade.addColorStop(1, '#0000');
        c.fillStyle = shade;
        c.fillRect(0, 0, 128, 128);
      }
    });
    const mesh = new T.InstancedMesh(
      new T.PlaneGeometry(blood ? 1.68 : 1.15, blood ? 1.45 : 0.85).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
      40,
    );
    mesh.count = 0;
    mesh.layers.set(1);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }
  const shadows = decals(false),
    blood = decals(true);
  blood.renderOrder = 1;
  const pool = [],
    dir = new V(),
    tmp = new V(),
    sphere = new T.Sphere(),
    point = new V(),
    ray = new T.Ray();
  let interval = 3,
    grid = 0;
  function spawn(target, near = false, sit = false, fixed = null) {
    let z = pool.find((o) => !o.active);
    if (!z) {
      if (pool.length >= 40) return;
      const actor = make(1 + (pool.length % 3));
      scene.add(actor.root);
      actor.root.visible = false;
      z = {
        ...actor,
        variant: variants[pool.length % 3],
        p: actor.root.position,
        goal: new V(),
        kick: new V(),
      };
      pool.push(z);
    }
    let corner;
    if (sit) {
      let best = 85;
      for (const c of corners) {
        const d = Math.hypot(c.x - target.x, c.z - target.z);
        if (
          d >= best ||
          d < 6 ||
          nav.blocked(c.x, c.z, 0.18) ||
          nav.vehicle(c.x, c.z, 0.7) ||
          pool.some((o) => o.active && Math.hypot(o.p.x - c.x, o.p.z - c.z) < 1.4)
        )
          continue;
        best = d;
        corner = c;
      }
    }
    camera.updateMatrixWorld();
    for (let i = 0; i < (fixed ? 1 : 350); i++) {
      let a = Math.random() * 6.283,
        r = 25 + Math.random() * (near && i < 220 ? 7 : 75),
        x = target.x + Math.sin(a) * r,
        b = target.z + Math.cos(a) * r;
      if (fixed) {
        [x, b] = fixed;
      }
      if (corner) {
        x = corner.x;
        b = corner.z;
      }
      if (
        nav.blocked(x, b, corner ? 0.18 : 0.65) ||
        nav.vehicle(x, b, 0.7) ||
        pool.some((o) => o.active && Math.hypot(o.p.x - x, o.p.z - b) < 1.4)
      )
        continue;
      tmp.set(x, 0.9, b).project(camera);
      if (!fixed && !corner && tmp.z < 1 && tmp.z > 0 && Math.abs(tmp.x) < 1.16 && Math.abs(tmp.y) < 1.16)
        continue;
      z.alert = near;
      z.p.set(x, nav.floor(x, b), b);
      z.goal.copy(z.p);
      z.kick.setScalar(0);
      Object.assign(z, {
        active: true,
        room: fixed?.[2] || null,
        street: !!fixed && !fixed[2],
        corner,
        state: corner ? 'SEATED' : 'IDLE',
        hp: 100,
        timer: Math.random() * 2,
        delay: 0,
        anim: 0,
        speed: z.variant.speed * (0.94 + Math.random() * 0.12),
        cool: 0,
        voice: Math.random() * 3,
      });
      z.root.scale.set(z.variant.width, z.variant.height * (0.97 + Math.random() * 0.06), 1);
      z.root.rotation.y = corner?.yaw ?? (z.room ? -Math.PI / 2 : Math.PI);
      z.clip = corner ? 'sit' : 'idle';
      z.root.visible = true;
      z.play(z.clip, 0.15);
      return;
    }
  }
  function remove(z) {
    z.active = z.root.visible = false;
  }
  function hurt(z, n, d, force) {
    z.alert = true;
    z.hp -= z.corner ? 100 : n;
    z.kick.copy(d).multiplyScalar(force);
    z.kick.y = 0;
    if (z.hp <= 0) {
      z.state = 'DEAD';
      z.timer = 4;
      game.kills++;
    } else {
      z.state = 'STAGGERED';
      z.timer = 0.29;
      z.alert = true;
    }
  }
  function shoot(r, max, damage) {
    let hit,
      head = false;
    for (const z of pool)
      if (z.active && z.hp > 0) {
        for (const h of z.corner ? [0.24, 0.51, 0.84] : [0.51, 0.94, 1.28, 1.63]) {
          sphere.center.copy(z.p);
          sphere.center.y += h * z.root.scale.y;
          const skull = h > (z.corner ? 0.78 : 1.5);
          if (skull)
            sphere.center.addScaledVector(tmp.set(0, 0, -0.127).applyQuaternion(z.root.quaternion), 1);
          sphere.radius = skull ? 0.19 : 0.318;
          if (r.intersectSphere(sphere, point) && point.distanceTo(r.origin) < max) {
            max = point.distanceTo(r.origin);
            hit = z;
            head = skull;
          }
        }
      }
    if (hit) {
      hurt(hit, head ? 110 : damage, r.direction, 2);
      game.hit = 0.16;
    }
    if (max < 125) {
      fx.emit(r.at(max, point), hit ? 2 : 1);
      if (!hit) fx.emit(point, 3);
    }
  }
  function update(dt, target, drive) {
    if (!game.started || game.mode === 'DEAD') return;
    let count = 0;
    for (const z of pool) if (z.active && z.hp > 0 && ++count > s.maxZombies) remove(z);
    if ((interval -= dt) <= 0) {
      interval = drive && Math.abs(car.state.speed) > 4 ? 0.35 : 2 + Math.random() * 3;
      if (count < s.maxZombies) {
        // Populate the next road segment as the car crosses the city.
        const a = car.state.yaw,
          side = (Math.random() - 0.5) * 14;
        if (drive && Math.abs(car.state.speed) > 4) {
          const dist = 37 + Math.random() * 46;
          spawn(target, false, false, [
            target.x - dist * Math.sin(a) + side * Math.cos(a),
            target.z - dist * Math.cos(a) - side * Math.sin(a),
          ]);
        } else spawn(target, false, Math.random() < 0.17);
      }
    }
    if ((grid -= dt) <= 0) {
      grid = 0.5;
      nav.flood(target);
    }
    for (const z of pool) {
      if (!z.active) continue;
      const p = z.p,
        d = p.distanceTo(target);
      z.delay += dt;
      z.anim += dt;
      if (
        z.room &&
        z.hp > 0 &&
        !z.alert &&
        !drive &&
        target.x < -23.8 &&
        target.x > -41 &&
        Math.abs(target.z - z.room) < 3.85
      )
        z.alert = true;
      if (z.room && z.hp > 0 && !z.alert) {
        z.delay = 0;
        continue;
      }
      if (d > 126) {
        remove(z);
        continue;
      }
      if (z.delay < (d > 52 ? 0.27 : d > 22 ? 0.095 : 0.025)) continue;
      const h = z.delay;
      z.delay = 0;
      z.timer -= h;
      z.cool -= h;
      z.voice -= h;
      let clip = 'idle';
      if (z.kick.lengthSq() > 0.01) {
        nav.move(p, z.kick.x * h, z.kick.z * h);
        z.kick.multiplyScalar(Math.exp(-4 * h));
      }
      if (z.hp <= 0) {
        if (z.timer < 0) {
          remove(z);
          continue;
        }
        clip = z.corner ? 'sit' : 'fall';
      } else if (
        d < 5 &&
        drive &&
        nav.vehicle(p.x, p.z, 0.42) &&
        Math.abs(car.state.speed) > 1 &&
        z.cool <= 0
      ) {
        dir
          .set(-Math.sin(car.state.yaw), 0, -Math.cos(car.state.yaw))
          .multiplyScalar(Math.sign(car.state.speed));
        hurt(z, Math.abs(car.state.speed) * 11, dir, 14);
        z.cool = 0.6;
        car.state.speed *= 0.968;
        game.shake = 0.14;
        sound('impact', p);
        clip = 'hit';
      } else if (z.corner) {
        z.clip = 'sit';
        continue;
      } else if (z.state === 'STAGGERED' && z.timer > 0) clip = 'hit';
      else {
        dir.subVectors(target, p);
        dir.y = 0;
        dir.normalize();
        ray.set(tmp.copy(p).setY(p.y + 1), dir);
        const clear = d < 41 && nav.distance(ray, d) >= d - 0.25;
        if (drive && Math.abs(car.state.speed) < 1 && z.street && !z.alert) {
          z.state = 'IDLE';
          z.clip = 'idle';
          continue;
        }
        if ((clear && d < (game.moving || drive ? 31 : 19)) || (z.alert && d < 44)) {
          z.state = 'CHASING';
          z.goal.copy(target);
          z.alert = true;
        } else if (
          (game.noise > 0 && d < 91) ||
          (drive && Math.abs(car.state.speed) > 4 && d < 82) ||
          (game.moving && d < 25)
        ) {
          z.state = 'INVESTIGATING';
          z.goal.copy(target);
          z.timer = 10;
        } else if (z.timer <= 0 && z.state !== 'CHASING') {
          z.state = Math.random() < 0.28 ? 'IDLE' : 'WANDERING';
          z.timer = 2 + Math.random() * 4;
          z.goal.copy(p).add(tmp.set(Math.random() * 10 - 5, 0, Math.random() * 10 - 5));
        }
        if (z.state === 'CHASING') z.goal.copy(target);
        if (d < 1.55 && !drive && clear) {
          z.state = 'ATTACKING';
          clip = 'attack';
          if (z.cool <= 0) {
            z.cool = 1.25;
            game.damage(z.variant.name === 'Walker' ? 18 : 12);
            sound(z.variant.name === 'Screamer' ? 'scream' : 'growl', p);
          }
        } else if (z.state !== 'IDLE') {
          dir.subVectors(z.goal, p);
          dir.y = 0;
          dir.normalize();
          if (
            (!clear && d < 40 && z.state !== 'WANDERING') ||
            (nav.vehicle(p.x + dir.x * 0.6, p.z + dir.z * 0.6, 0.32) && !drive)
          )
            nav.steer(p, dir);
          const speed = z.state === 'CHASING' ? z.speed : z.state === 'INVESTIGATING' ? 1.68 : 0.69;
          for (const other of pool)
            if (other.active && other !== z && other.hp > 0 && p.distanceToSquared(other.p) < 0.68)
              dir.addScaledVector(tmp.subVectors(p, other.p).normalize(), 1.13);
          dir.clampLength(0, 1);
          z.root.rotation.y = Math.atan2(-dir.x, -dir.z);
          nav.move(p, dir.x * h * speed, dir.z * h * speed);
          clip = speed > 2 ? 'run' : speed > 1 ? 'walk' : 'wander';
          if (z.voice < 0 && d < 23) {
            z.voice = 1 + Math.random() * 2;
            sound(z.variant.name === 'Screamer' ? 'scream' : Math.random() < 0.4 ? 'growl' : 'step', p);
          }
        }
      }
      if (z.hp > 0) nav.unstick(p);
      p.y = nav.floor(p.x, p.z);
      z.clip = clip;
    }
  }
  // Animate once per presented frame. Prioritize nearby visible faces and
  // share contact shadows instead of reskinning the crowd in extra passes.
  function prepare() {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    visible.length = shadows.count = blood.count = 0;
    sphere.radius = 1.45;
    for (const z of pool) {
      if (!z.active) continue;
      sphere.center.copy(z.p);
      sphere.center.y += 0.95;
      z.range = camera.position.distanceToSquared(z.p);
      z.root.visible = z.range < 108 * 108 && frustum.intersectsSphere(sphere);
      if (z.root.visible) visible.push(z);
    }
    visible.sort((a, b) => a.range - b.range);
    for (let i = 0; i < visible.length; i++) {
      const z = visible[i],
        p = z.p;
      const full = (i < 8 && z.range < 14 * 14) || z.range < 3 * 3;
      z.detail(full);
      if (z.anim >= (z.corner ? 0.14 : full ? 0.022 : z.range < 22 * 22 ? 0.055 : 0.16)) {
        z.play(z.clip, Math.min(z.anim, 0.4));
        z.anim = 0;
      }
      if (z.range < 32 * 32)
        shadows.setMatrixAt(shadows.count++, matrix.makeTranslation(p.x, p.y + 0.03, p.z));
      if (z.corner) {
        tmp.set(0, 0.035, -0.24).applyQuaternion(z.root.quaternion).add(p);
        blood.setMatrixAt(blood.count++, matrix.makeTranslation(tmp.x, tmp.y, tmp.z));
      }
    }
    shadows.instanceMatrix.needsUpdate = blood.instanceMatrix.needsUpdate = true;
  }
  return {
    pool,
    prepare,
    update,
    shoot,
    start(p) {
      if (!game.started) {
        game.started = true;
        const placements = [
          [1.3, 78.5],
          [5.2, 72],
          [-1.65, 75],
          [-34, 88, 88],
          [-35, 96, 96],
          [-33, 80, 80],
          [-5.4, 70],
          [4, 64],
          [7.8, 80],
          [-2, 54],
          [1.1, 42],
          [-4, 26],
          [6, 14],
          [0.8, -18],
          [-5, -43],
        ];
        for (let i = 0; i < Math.min(22, s.maxZombies); i++)
          spawn(p, false, i === 15 || i === 16 || i === 17, placements[i]);
      }
    },
    reset() {
      pool.forEach(remove);
      interval = 3;
      grid = 0;
      game.started = false;
    },
  };
}
