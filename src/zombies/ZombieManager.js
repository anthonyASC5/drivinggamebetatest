import { canvasMap } from '../world.js';
import { inPark, park } from '../Park.js';
import { roads } from '../world.js';
import * as T from 'three';
const V = T.Vector3;
// Street infected share the budget in the settings. The park's horde and the
// loiterers who never leave their patch of pavement are counted separately.
export const CAP = 124;
const HORDE = 56,
  POSTS = 9;
// Seven kinds, each with its own sculpt, pace, stamina and way of hitting.
// Armour is the share of body damage that a vest lets through.
export const kinds = {
  slow: { speed: 0.65, hp: 100, bite: 16, rate: 1.7, width: 1.05, height: 1, share: 22, strike: 'claw' },
  medium: { speed: 1.4, hp: 110, bite: 16, rate: 1.3, width: 1, height: 1.01, share: 26, strike: 'claw' },
  fast: { speed: 3.94, hp: 78, bite: 11, rate: 0.95, width: 0.94, height: 0.98, share: 13, strike: 'lunge' },
  police: { speed: 0.56, hp: 240, bite: 22, rate: 1.9, width: 1.06, height: 1.03, share: 9, strike: 'bash', armour: 0.36 },
  green: { speed: 0.945, hp: 230, bite: 26, rate: 1.8, width: 1.1, height: 1.05, share: 8, strike: 'bash' },
  scary: { speed: 2.97, hp: 135, bite: 18, rate: 1.05, width: 0.98, height: 1.09, share: 9, strike: 'lunge', screams: true },
  woman: { speed: 2.07, hp: 92, bite: 13, rate: 1.1, width: 0.96, height: 0.98, share: 13, strike: 'claw', screams: true },
};
for (const [name, k] of Object.entries(kinds)) k.name = name;
const total = Object.values(kinds).reduce((n, k) => n + k.share, 0);
function anyKind(random = Math.random) {
  let n = random() * total;
  for (const k of Object.values(kinds)) if ((n -= k.share) <= 0) return k.name;
  return 'medium';
}
export function zombies(scene, camera, make, nav, car, s, sound, fx, game, corners) {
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
      CAP,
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
    grid = 0,
    hush = 0,
    posting = 0,
    parkLeft = HORDE,
    parkIn = false;
  // By day they keep to the pavements and alleys: nothing sets foot on the road.
  const asphalt = (x, z) => roads.some((r) => Math.abs(x - r) < 11.2 || Math.abs(z - r) < 11.2);
  const sunny = () => !game.indoors && (game.daylight ?? 0) > 0.5;
  // The nearest way off the road, for anyone caught out there at dawn.
  function kerb(p, out) {
    let near = Infinity;
    for (const r of roads) for (const [axis, at] of [['x', p.x], ['z', p.z]]) if (Math.abs(at - r) < 11.2) {
      const side = at < r ? -1 : 1, d = 11.8 - Math.abs(at - r);
      if (d < near && !nav.blocked(axis === 'x' ? r + side * 12.2 : p.x, axis === 'z' ? r + side * 12.2 : p.z, 0.3)) {
        near = d;
        out.copy(p)[axis] = r + side * 12.4;
      }
    }
    return near < Infinity;
  }
  const roaming = (z) => z.active && z.hp > 0 && !z.post && !z.park;
  function spawn(target, near = false, sit = false, fixed = null, role = '') {
    const post = role === 'post';
    // Bodies are pooled by kind, since each kind has its own sculpt and clips.
    const kind = (typeof role === 'object' && role?.kind) || (post ? (Math.random() < 0.8 ? 'slow' : 'police') : anyKind());
    let z = pool.find((o) => !o.active && o.kind === kind);
    if (!z && pool.length >= CAP) z = pool.find((o) => !o.active);
    if (!z) {
      if (pool.length >= CAP) return;
      const actor = make(kind);
      scene.add(actor.root);
      actor.root.visible = false;
      z = { ...actor, kind, variant: kinds[kind], p: actor.root.position, goal: new V(), kick: new V() };
      pool.push(z);
    }
    let corner;
    if (sit || post) {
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
      if (post) {
        if (!corner) return;
        // Stand a little along the wall from where the seated ones rest.
        const along = (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 1.6), flat = Math.abs(Math.sin(corner.yaw)) < 0.5;
        fixed = [corner.x + (flat ? along : 0), corner.z + (flat ? 0 : along), 0, corner.yaw];
        corner = undefined;
      }
    }
    camera.updateMatrixWorld();
    if (sunny() && fixed && !role) {
      // Ahead of the car, but beside the road rather than on it.
      tmp.set(fixed[0], 0, fixed[1]);
      if (asphalt(tmp.x, tmp.z) && kerb(tmp, point)) fixed = [point.x, point.z];
    }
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
      if (sunny() && !role?.lodged && asphalt(x, b)) continue;
      if (
        nav.blocked(x, b, corner || post ? 0.18 : 0.65) ||
        nav.vehicle(x, b, 0.7) ||
        pool.some((o) => o.active && Math.hypot(o.p.x - x, o.p.z - b) < 1.4)
      )
        continue;
      tmp.set(x, 0.9, b).project(camera);
      if ((!fixed || (post && game.settled)) && !corner && tmp.z < 1 && tmp.z > 0 && Math.abs(tmp.x) < 1.16 && Math.abs(tmp.y) < 1.16)
        continue;
      z.alert = near;
      z.p.set(x, nav.floor(x, b), b);
      z.goal.copy(z.p);
      z.kick.setScalar(0);
      Object.assign(z, {
        guard: false,
        active: true,
        // A few of the slow ones have lost the use of their legs.
        crawl: z.kind === 'slow' && !role && !corner && Math.random() < 0.3,
        resident: role?.resident || null,
        lodged: !!role?.lodged,
        follows: !!role?.follows,
        swing: 0,
        post,
        park: role === 'park',
        ring: null,
        rasp: Math.random() * 3,
        room: fixed?.[2] || null,
        street: !!fixed && !fixed[2] && !role,
        corner,
        state: corner ? 'SEATED' : 'IDLE',
        hp: z.variant.hp,
        timer: Math.random() * 2,
        delay: 0,
        anim: 0,
        speed: z.variant.speed * (0.94 + Math.random() * 0.12),
        cool: 0,
        wake: 0,
        wind: 0,
        voice: Math.random() * 3,
      });
      z.root.scale.set(
        z.variant.width,
        z.variant.height * (0.97 + Math.random() * 0.06),
        1,
      );
      z.root.rotation.y = corner?.yaw ?? fixed?.[3] ?? (role === 'park' ? Math.random() * 6.28 : z.room ? -Math.PI / 2 : Math.PI);
      z.clip = corner ? 'sit' : post ? 'lean' : 'idle';
      z.root.visible = true;
      z.play(z.clip, 0.15);
      return z;
    }
  }
  function remove(z) {
    z.active = z.root.visible = z.held = false;
    z.root.rotation.x = z.root.rotation.z = 0;
  }
  function hurt(z, n, d, force, head = false) {
    z.alert = true;
    z.hp -= z.corner ? 400 : n;
    z.kick.copy(d).multiplyScalar(force);
    z.kick.y = 0;
    if (z.hp <= 0) {
      z.state = 'DEAD';
      z.timer = 4;
      if (z.park) parkLeft--;
      game.kills++;
      game.coins += head ? 150 : 100;
      // One marker for a kill, a doubled one for a headshot.
      game.mark?.(head ? 2 : 1);
      // One roll decides the drop: a medkit one time in ten, ammunition three in twenty.
      const roll = Math.random();
      if (roll < 0.1) game.drop?.(z.p, 'med');
      else if (roll < 0.25) game.drop?.(z.p, 'ammo');
      if (z.resident) z.resident.dead = true;
    } else {
      z.wind = 0;
      z.state = 'STAGGERED';
      z.timer = force > 3 ? 0.62 : 0.29;
    }
  }
  // Where each kind can be struck: hips, belly, chest and skull.
  function shoot(r, max, damage, blade = null) {
    let hit,
      head = false;
    for (const z of pool)
      if (z.active && z.hp > 0) {
        for (const h of z.corner ? [0.24, 0.51, 0.84] : [0.51, 0.94, 1.28, 1.63]) {
          sphere.center.copy(z.p);
          if (z.crawl) {
            sphere.center.addScaledVector(
              tmp.set(0, 0, -1).applyQuaternion(z.root.quaternion),
              (h - 1) * 0.9,
            );
            sphere.center.y += 0.31;
          } else sphere.center.y += h * z.root.scale.y;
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
    const great = game.boss?.test(r, max);
    if (great) {
      max = great.distance;
      hit = null;
      if (great.head) game.mark?.(2);
      game.boss.hurt(blade ? damage * 0.6 : damage, great.head);
      fx.emit(r.at(max, point), 2);
      fx.emit(point, 2);
      return;
    }
    if (hit) {
      // A bullet through the skull ends it. A vest soaks up most body hits,
      // and hand weapons do half as much again to the head.
      const amount = blade ? damage * (head ? 1.5 : hit.variant.armour ? 0.6 : 1) : head ? 999 : damage * (hit.variant.armour ?? 1);
      if (!blade && !head && hit.variant.armour) sound('vest', hit.p);
      hurt(hit, amount, r.direction, blade?.knock ?? 2, head);
      game.hit = 0.16;
    }
    if (max < 125) {
      fx.emit(r.at(max, point), hit ? 2 : 1);
      if (!hit) fx.emit(point, 3);
    }
    return hit || null;
  }
  // A wide swing also clips whoever is standing beside the first one struck.
  function cleave(from, yaw, reach, damage, knock, arc, spared) {
    let left = arc - 1;
    for (const z of pool) {
      if (left <= 0) break;
      if (!z.active || z.hp <= 0 || z === spared) continue;
      dir.subVectors(z.p, from).setY(0);
      const d = dir.length();
      if (d > reach || (-Math.sin(yaw) * dir.x - Math.cos(yaw) * dir.z) / (d || 1) < 0.55) continue;
      left--;
      hurt(z, damage * 0.7 * (z.variant.armour ? 0.6 : 1), dir.normalize(), knock);
      fx.emit(point.copy(z.p).setY(z.p.y + 1.2), 2);
    }
  }
  // Everything in the open near a grenade is thrown back, less with distance.
  function blast(at, radius, damage) {
    let n = 0;
    for (const z of pool) {
      if (!z.active || z.hp <= 0) continue;
      dir.copy(z.p).setY(z.p.y + 0.9).sub(at);
      const d = dir.length();
      if (d > radius) continue;
      ray.set(tmp.copy(at).setY(at.y + 0.25), dir.normalize());
      if (d > 1.4 && nav.distance(ray, d) < d - 0.7) continue;
      hurt(z, damage * (1 - (d / radius) ** 1.6 * 0.75) * (z.variant.armour ? 0.7 : 1), dir, 9);
      n++;
    }
    return n;
  }
  function update(dt, target, drive) {
    if (!game.started || game.mode === 'DEAD') return;
    let count = 0;
    hush -= dt;
    // Inside a building nobody new wanders in off the street.
    const sun = sunny(), most = sun ? Math.ceil(s.maxZombies * 0.55) : s.maxZombies;
    const within = !!game.indoors, girth = within ? 0.32 : 0.42;
    if (!within) {
      for (const z of pool) if (roaming(z) && ++count > most && (!sun || z.p.distanceTo(target) > 45)) remove(z);
      populate(dt, target);
    }
    if (!within && (interval -= dt) <= 0) {
      interval = drive && Math.abs(car.state.speed) > 4 ? 0.35 : 2 + Math.random() * 3;
      if (count < most) {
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
    if (!drive && (grid -= dt) <= 0) {
      grid = within ? 0.25 : 0.5;
      nav.flood(target);
    }
    for (const z of pool) {
      if (!z.active) continue;
      // Caught in a gravity well, it has no say in anything.
      if (z.held) {
        z.anim += dt;
        continue;
      }
      const p = z.p,
        d = p.distanceTo(target);
      // Anything breathing nearby is heard before it is seen.
      if (z.hp > 0 && d < (drive ? 8 : 15) && (z.rasp -= dt) <= 0 && hush <= 0) {
        z.rasp = 1.8 + Math.random() * 4.4;
        hush = 0.24 + Math.random() * 0.3;
        sound(z.state === 'CHASING' && Math.random() < 0.25 ? (z.variant.screams ? 'scream' : 'snarl') : 'rasp', p);
      }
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
      // Lodgers stay put until they see you, hear a shot, or you are close by.
      if (z.lodged && z.hp > 0 && !z.alert) {
        dir.subVectors(target, p).setY(0).normalize();
        ray.set(tmp.copy(p).setY(p.y + 1), dir);
        if ((d < 11 && nav.distance(ray, d) >= d - 0.3) || (game.noise > 0.3 && d < 13)) {
          // It has to notice you first: a moment to back off or take aim.
          z.alert = true;
          z.wake = 0.9 + Math.random() * 0.5;
          if (d < 9 && !nav.walled(p, target)) sound('growl', p);
        } else {
          z.clip = 'lean';
          z.delay = 0;
          continue;
        }
      }
      if (z.room && z.hp > 0 && !z.alert) {
        z.delay = 0;
        continue;
      }
      // Keep the alley defenders dormant while the player is elsewhere.
      if (z.guard && z.hp > 0 && d > 38) {
        z.clip = 'idle';
        z.delay = z.anim = 0;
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
      z.swing -= h;
      z.wake -= h;
      let clip = 'idle';
      if (z.kick.lengthSq() > 0.01) {
        nav.unstick(p);
        nav.move(p, z.kick.x * h, z.kick.z * h, girth);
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
        hurt(z, 999, dir, 8);
        game.hit = 0.24;
        z.cool = 0.6;
        car.state.speed *= 0.968;
        game.shake = 0.14;
        sound('impact', p);
        clip = 'hit';
      } else if (drive) {
        z.alert = false;
        z.state = 'IDLE';
        clip = z.corner ? 'sit' : z.post ? 'lean' : 'idle';
      } else if (z.corner) {
        if (!drive && d < 11) {
          z.corner = null;
          z.alert = true;
          z.state = 'CHASING';
        } else {
          z.clip = 'sit';
          continue;
        }
      } else if (z.post && (!z.alert || d > 17)) {
        // Loiterers hold their spot until you are nearly touching them.
        z.alert = d < 6.5;
        if (!z.alert) {
          z.state = 'IDLE';
          z.clip = 'lean';
          continue;
        }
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
        // Sluggish in the sun: they notice less and lose interest sooner.
        const dull = sun && !z.park && !z.follows ? 0.45 : 1;
        if ((z.guard && d < 22 * dull) || (clear && d < (game.moving || drive ? 31 : 19) * dull) || (z.alert && d < 44 * dull) || (within && z.alert)) {
          z.state = 'CHASING';
          z.goal.copy(target);
          z.alert = true;
        } else if (
          (game.noise > 0 && d < 91 * dull) ||
          (drive && Math.abs(car.state.speed) > 4 && d < 82 * dull) ||
          (game.moving && d < 25 * dull)
        ) {
          z.state = 'INVESTIGATING';
          z.goal.copy(target);
          z.timer = 10;
        } else if (z.timer <= 0 && z.state !== 'CHASING') {
          z.state = Math.random() < (dull < 1 ? 0.72 : 0.28) ? 'IDLE' : 'WANDERING';
          z.timer = 2 + Math.random() * 4;
          z.goal.copy(p).add(tmp.set(Math.random() * 10 - 5, 0, Math.random() * 10 - 5));
        }
        if (z.state === 'CHASING') z.goal.copy(target);
        // Out on the road when the sun is up: head for the pavement first.
        const stray = sun && !z.follows && asphalt(p.x, p.z) && kerb(p, z.goal);
        if (stray && d > 1.55) z.state = 'WANDERING';
        // A blow lands partway through its swing, and only if you are still there.
        if (z.wind > 0 && (z.wind -= h) <= 0 && d < 1.7 && clear && !game.aloft) {
          game.damage(z.variant.bite);
          sound(z.variant.screams ? 'scream' : 'growl', p);
        }
        if (z.wake > 0) {
          z.state = 'IDLE';
          z.root.rotation.y = Math.atan2(p.x - target.x, p.z - target.z);
          clip = 'idle';
        } else if (d < 1.55 && !drive && clear && !game.aloft) {
          z.state = 'ATTACKING';
          z.root.rotation.y = Math.atan2(p.x - target.x, p.z - target.z);
          clip = z.swing > 0 ? z.variant.strike : 'attack';
          if (z.cool <= 0) {
            z.cool = z.variant.rate;
            z.swing = z.length(z.variant.strike);
            z.fresh = true;
            clip = z.variant.strike;
            z.wind = Math.min(0.48, z.swing * 0.55);
          }
        } else if (z.state !== 'IDLE') {
          dir.subVectors(z.goal, p);
          dir.y = 0;
          dir.normalize();
          let route = true;
          if (
            ((!clear || within) && d < 40 && z.state !== 'WANDERING') ||
            (nav.vehicle(p.x + dir.x * 0.6, p.z + dir.z * 0.6, 0.32) && !drive)
          )
            route = nav.steer(p, dir) !== false;
          const speed = z.post || z.crawl ? (z.crawl ? 0.5 : z.speed) : (z.state === 'CHASING' ? z.speed : z.state === 'INVESTIGATING' ? 1.51 : 0.62) * (z.park && game.duel ? 0.55 : 1) * (dull < 1 ? (stray ? 1.6 : 0.8) : 1);
          for (const other of pool)
            if (other.active && other !== z && other.hp > 0 && p.distanceToSquared(other.p) < 0.68)
              dir.addScaledVector(tmp.subVectors(p, other.p).normalize(), 1.13);
          dir.clampLength(0, 1);
          z.root.rotation.y = Math.atan2(-dir.x, -dir.z);
          // With no way round, stand and wait rather than press against the wall.
          if (!route && !clear) {
            z.clip = 'idle';
            continue;
          }
          // The kerb is as far as it will go in daylight.
          if (sun && !stray && !z.follows && asphalt(p.x + dir.x * 0.45, p.z + dir.z * 0.45)) {
            z.clip = z.state === 'CHASING' ? 'loom' : 'idle';
            continue;
          }
          nav.move(p, dir.x * h * speed, dir.z * h * speed, girth);
          clip = z.post ? 'drag' : speed > 1.8 ? 'run' : speed > 0.9 ? 'walk' : z.kind === 'slow' || z.kind === 'police' ? 'drag' : 'wander';
          if (z.voice < 0 && d < 12) {
            z.voice = 0.7 + Math.random() * 1.4;
            sound('shuffle', p);
          }
        }
      }
      if (z.hp > 0) nav.unstick(p);
      p.y = nav.floor(p.x, p.z);
      z.clip = clip;
    }
  }
  // Keep loiterers posted along nearby pavements, and stock the park as the
  // player nears it. Killed park infected stay dead for the rest of the run.
  function populate(dt, target) {
    if ((posting -= dt) <= 0) {
      posting = 0.7;
      if (pool.filter((z) => z.active && z.post && z.hp > 0).length < POSTS) spawn(target, false, false, null, 'post');
    }
    const close = inPark(target.x, target.z, 52);
    if (close && !parkIn) {
      const here = pool.filter((z) => z.active && z.park && z.hp > 0).length;
      if (here >= parkLeft) parkIn = true;
      else
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * 6.28, r = 11 + Math.random() * 30, x = park.x + Math.sin(a) * r, z = park.z + Math.cos(a) * r;
          if (Math.hypot(x - target.x, z - target.z) > 15) spawn(target, false, false, [x, z], 'park');
        }
    } else if (parkIn && !inPark(target.x, target.z, 74)) {
      parkIn = false;
      for (const z of pool) if (z.active && z.park) remove(z);
    }
  }
  // Death scene: the nearest infected close in and settle round the body.
  // `hard` places them while the player's eyes are shut.
  function surround(p, hard) {
    const seats = [];
    for (let i = 0; i < 14; i++) {
      const inner = i < 5, a = inner ? (i / 5) * 6.28 + 0.4 : ((i - 5) / 9) * 6.28 + 0.15, r = inner ? 1.12 : 2.15 + (i % 3) * 0.42;
      const x = p.x + Math.sin(a) * r * (inner ? 0.86 : 1), z = p.z + Math.cos(a) * r;
      if (!nav.blocked(x, z, 0.2) && !nav.walled(p, tmp.set(x, 0, z)) && !nav.vehicle(x, z, 0.25) && Math.abs(nav.floor(x, z) - p.y) < 0.6) seats.push([x, z, inner ? 'feast' : 'loom']);
    }
    const near = pool.filter((z) => z.active && z.hp > 0 && !z.crawl).sort((a, b) => a.p.distanceToSquared(p) - b.p.distanceToSquared(p));
    for (const z of pool) z.ring = null;
    for (const [i, [x, y, clip]] of seats.entries()) {
      let z = near[i];
      if (!z && hard) z = spawn(p, false, false, [p.x + 40, p.z + 40, 0], 'ring') ?? null;
      if (!z && hard) {
        z = pool.find((o) => !o.active);
        if (z) {
          Object.assign(z, { active: true, hp: 100, anim: 0, corner: null, post: false, park: false, room: null, crawl: false, lodged: false, resident: null, alert: true });
          z.root.visible = true;
        }
      }
      if (!z) continue;
      z.ring = [x, y, clip];
      z.corner = null;
      if (hard) z.p.set(x, nav.floor(x, y), y);
    }
  }
  function mourn(dt, p) {
    hush -= dt;
    for (const z of pool) {
      if (!z.active) continue;
      z.anim += dt;
      if (z.hp <= 0) continue;
      if (!z.ring) {
        z.clip = z.corner ? 'sit' : z.post ? 'lean' : 'idle';
        continue;
      }
      const dx = z.ring[0] - z.p.x, dz = z.ring[1] - z.p.z, d = Math.hypot(dx, dz);
      if (d > 0.14) {
        const step = Math.min(d, dt * 1.12);
        nav.move(z.p, (dx / d) * step, (dz / d) * step);
        z.root.rotation.y = Math.atan2(-dx, -dz);
        z.clip = 'walk';
      } else {
        z.root.rotation.y = Math.atan2(z.p.x - p.x, z.p.z - p.z);
        z.clip = z.ring[2];
      }
      z.p.y = nav.floor(z.p.x, z.p.z);
      if (hush <= 0 && d < 4 && Math.random() < dt * 0.8) {
        hush = 0.5;
        sound(z.clip === 'feast' && Math.random() < 0.6 ? 'gnaw' : 'rasp', z.p);
      }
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
      const full = (i < 6 && z.range < 9 * 9) || z.range < 2.4 * 2.4;
      z.detail(full ? 0 : z.range < 20 * 20 && i < 26 ? 1 : 2);
      if (z.anim >= (z.corner ? 0.14 : full ? 0.022 : z.range < 22 * 22 ? 0.055 : 0.16)) {
        z.play(z.crawl && z.hp > 0 ? 'crawl' : z.clip, Math.min(z.anim, 0.4), z.fresh);
        z.fresh = false;
        z.anim = 0;
      }
      if (z.range < 32 * 32)
        shadows.setMatrixAt(shadows.count++, matrix.makeTranslation(p.x, p.y + 0.03, p.z));
      if (z.corner || z.crawl) {
        tmp
          .set(0, 0.035, z.crawl ? 0.55 : -0.24)
          .applyQuaternion(z.root.quaternion)
          .add(p);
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
    surround,
    mourn,
    start(p, guardedCar) {
      if (!game.started) {
        game.started = true;
        if (game.indoors) return;
        // Sample walkable points along both alley approaches, closest posts first.
        let guards = 0;
        if (guardedCar) {
          const quota = Math.min(8, Math.ceil(s.maxZombies / 4));
          for (let depth = 2.8; depth <= 22 && guards < quota; depth += 2.4) {
            for (const side of [-1, 1]) {
              if (guards >= quota) break;
              const x = guardedCar.x + side * (guards % 2 ? 0.7 : 0.4);
              const z = guardedCar.z + side * depth;
              const defender = spawn(p, false, false, [x, z]);
              if (defender) {
                defender.guard = true;
                guards++;
              }
            }
          }
        }
        const placements = [
          [p.x + 2, p.z - 18],
          [p.x - 4, p.z - 26],
          [p.x + 3, p.z - 35],
          [-34, 88, 88],
          [-35, 96, 96],
          [-33, 80, 80],
          [-5.4, 70],
          [4, 64],
          [7.8, 80],
          [-2, 54],
          [1.1, 42],
          [-4, 26],
          [46, 43],
          [-166, 24],
          [-5, -43],
        ];
        for (let i = 0; i < Math.min(22, s.maxZombies - guards); i++)
          spawn(p, false, i === 15 || i === 16 || i === 17, placements[i]);
        for (let i = 0; i < POSTS; i++) spawn(p, false, false, null, 'post');
        game.settled = true;
      }
    },
    // Empty a building, or stock one with a few dormant residents.
    evict(test) {
      for (const z of pool) if (z.active && test(z.p)) remove(z);
    },
    // Wake a storey's residents where they stand. `flags` marks followers.
    lodge(target, residents, flags = {}) {
      for (const o of residents) {
        if (o.dead) continue;
        if (!pool.some((z) => !z.active) && pool.length >= CAP) remove(pool.reduce((a, b) => (a.p.distanceTo(target) > b.p.distanceTo(target) ? a : b)));
        const z = spawn(target, false, false, [o.x, o.z, null, o.yaw ?? Math.random() * 6.28], { kind: o.kind, resident: o, lodged: true, ...flags });
        if (z) {
          z.clip = 'lean';
          if (flags.follows) z.alert = true;
        }
      }
    },
    cleave,
    blast,
    // A door swings open: whoever is behind it is knocked back and thrown off.
    startle(at, from, reach = 2.6) {
      for (const z of pool) {
        if (!z.active || z.hp <= 0 || Math.hypot(z.p.x - at.x, z.p.z - at.z) > reach) continue;
        z.wake = Math.max(z.wake, 1.4);
        z.wind = 0;
        z.kick.subVectors(z.p, from).setY(0).normalize().multiplyScalar(3.4);
      }
    },
    shove: hurt,
    fell: (z) => hurt(z, 9999, dir.set(0, 0, 0), 0),
    // People come back onto the street without waking the park's dead.
    refill(p) {
      game.started = false;
      this.start(p, null);
    },
    // Build the bodies and their materials before play, so none arrives mid-frame.
    stock(counts) {
      for (const [kind, n] of Object.entries(counts))
        for (let i = pool.filter((z) => z.kind === kind).length; i < n; i++) {
          const actor = make(kind);
          scene.add(actor.root);
          actor.root.visible = false;
          pool.push({ ...actor, kind, variant: kinds[kind], active: false, hp: 0, p: actor.root.position, goal: new V(), kick: new V() });
        }
    },
    reset() {
      pool.forEach(remove);
      game.settled = parkIn = false;
      parkLeft = HORDE;
      interval = 3;
      grid = 0;
      game.started = false;
    },
  };
}
