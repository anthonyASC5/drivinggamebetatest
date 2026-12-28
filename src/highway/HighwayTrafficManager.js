import * as T from 'three';
import { CHUNK, LANE, OPPOSITE, ramp } from './Track.js';
import { trafficMaterial } from './TrafficModels.js';

// Traffic on rails that bend: each vehicle is a distance along the road, an
// offset across it and a driver. Followers use the Intelligent Driver Model;
// lane changes are signalled first, and only made into a gap that is there.
export const DENSITY = { Empty: 0, Light: 20, Normal: 40, Heavy: 70, Extreme: 100, Gridlock: 150 };
const BEHIND = 260, CELL = 60, CAP = 72, { clamp, damp } = T.MathUtils;
export function trafficManager({ scene, track, models }) {
  const cars = [], idle = [], oncoming = [], cells = new Map(), gloss = trafficMaterial(true), plain = trafficMaterial(false), batches = [], total = models.reduce((a, m) => a + m.share, 0);
  let target = 40, ahead = 1300, serial = 0, tick = 0;
  // One instanced batch per model and level of detail.
  for (const model of models)
    model.batches = model.lods.map((source, level) => {
      const geo = new T.BufferGeometry();
      for (const [k, a] of Object.entries(source.attributes)) geo.setAttribute(k, a);
      geo.setIndex(source.index);
      const paint = new T.InstancedBufferAttribute(new Float32Array(CAP * 4), 4), signal = new T.InstancedBufferAttribute(new Float32Array(CAP * 2), 2);
      geo.setAttribute('paint', paint);
      geo.setAttribute('signal', signal);
      const mesh = new T.InstancedMesh(geo, level ? plain : gloss, CAP);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      paint.setUsage(T.DynamicDrawUsage);
      signal.setUsage(T.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = level === 0;
      mesh.layers.set(1);
      scene.add(mesh);
      batches.push(mesh);
      return { mesh, paint, signal };
    });
  // Lamps far away are smaller than a pixel, so each car also gets a glow.
  const MAX = 460, glowAt = new Float32Array(MAX * 3), glowLook = new Float32Array(MAX * 4), glowGeo = new T.BufferGeometry();
  glowGeo.setAttribute('position', new T.BufferAttribute(glowAt, 3).setUsage(T.DynamicDrawUsage));
  glowGeo.setAttribute('look', new T.BufferAttribute(glowLook, 4).setUsage(T.DynamicDrawUsage));
  const glowMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { tall: { value: 1080 }, power: { value: 1 }, haze: { value: 0 } },
    vertexShader: `attribute vec4 look;uniform float tall,haze;varying vec3 tint;varying float fade;
void main(){
  vec4 p=viewMatrix*vec4(position,1.);
  p.z+=.6;
  float dist=max(1.,-p.z);
  gl_Position=projectionMatrix*p;
  gl_PointSize=clamp(tall*look.w/dist,2.2,90.);
  tint=look.rgb;
  fade=min(1.,tall*look.w/dist/2.2)*exp(-dist*haze)*smoothstep(4.,16.,dist);
}`,
    fragmentShader: `uniform float power;varying vec3 tint;varying float fade;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float r=dot(q,q);
  if(r>1.)discard;
  gl_FragColor=vec4(tint*(exp(-r*9.)+.12*(1.-r)*(1.-r)),1.)*fade*power;
}`,
  });
  const glow = new T.Points(glowGeo, glowMat);
  glow.frustumCulled = false;
  glow.layers.set(0);
  scene.add(glow);
  // Pools of headlight on the road ahead of each nearby car.
  const beamGeo = new T.PlaneGeometry(1, 1, 1, 6).rotateX(-Math.PI / 2), beamMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { power: { value: 1 } },
    vertexShader: 'varying vec2 at;void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 at;uniform float power;
void main(){
  float along=at.y,side=abs(at.x-.5)*2.;
  float spread=mix(.3,1.,along);
  float light=exp(-pow(side/spread,2.)*3.2)*smoothstep(0.,.1,along)*pow(1.-along,1.5);
  gl_FragColor=vec4(vec3(1.,.93,.8)*light*.085*power,1.);
}`,
  }), beams = new T.InstancedMesh(beamGeo, beamMat, 64);
  beams.frustumCulled = false;
  beams.layers.set(1);
  beams.renderOrder = 1;
  scene.add(beams);

  const lanesAt = (s) => Math.max(1, Math.floor(track().at(s).lanes + 0.02));
  function pickModel(lane, lanes) {
    let r = Math.random() * total;
    for (const m of models) if ((r -= m.share) <= 0) return m.heavy && m.name !== 'Van' && lane === 0 && lanes > 2 ? pickModel(lane, lanes) : m;
    return models[0];
  }
  // Left lanes run faster. Everyone has their own idea of how much faster.
  const pace = (lane, lanes, model, eager) => (24.5 + (1 - lane / Math.max(1, lanes - 1)) * 8.5) * model.pace * eager * (target > 120 ? 0.72 : target > 85 ? 0.92 : 1);
  function dress(car, s, lane, lanes, way = 1) {
    const model = pickModel(lane, lanes), color = model.colors[Math.floor(Math.random() * model.colors.length)], eager = 0.92 + Math.random() * 0.2;
    return Object.assign(car, {
      id: ++serial, model, color: new T.Color(color), eager, s, lane, d: (lane + 0.5) * LANE + (Math.random() - 0.5) * 0.4, drift: Math.random() * 9, side: 0, want: lane, v: 0, a: 0, way, w: model.w, l: model.l, h: model.h,
      gap: 1 + Math.random() * 0.8, nerve: Math.random(), signal: 0, blink: 0, brake: false, change: 0, yaw: 0, spin: 0, slide: 0, hurt: 0, fall: 0, over: 0, tip: 0, wary: 0, calm: 3 + Math.random() * 14, ramp: false, y: 0, x: 0, z: 0, h_: 0, range: 0, lag: 0, near: 9, beside: false, counted: false, touched: false, flash: 0,
    });
  }
  const clear = (s, lane, room) => cars.every((c) => Math.abs(c.s - s) > room + c.l || (c.lane !== lane && c.want !== lane));
  function spawn(at, from = null) {
    for (let tries = 0; tries < 12; tries++) {
      const s = from ? from[0] + Math.random() * (from[1] - from[0]) : at + Math.random() * 90, lanes = lanesAt(s), lane = Math.floor(Math.random() * lanes), p = track().at(s);
      if (s < 0 || (p.works > 0.02 && lane >= lanes - 1) || !clear(s, lane, target > 110 ? 13 : 18)) continue;
      const car = dress(idle.pop() ?? {}, s, lane, lanes);
      car.v = pace(lane, lanes, car.model, car.eager) * 0.96;
      // Join the flow at its own speed, not at an ideal one.
      for (const c of cars) if (inLane(c, lane) && Math.abs(c.s - s) < 70) car.v = c.s > s ? Math.min(car.v, c.v) : Math.max(car.v, Math.min(c.v, car.v + 3));
      cars.push(car);
      return car;
    }
    return null;
  }
  const retire = (list, i) => idle.push(list.splice(i, 1)[0]);
  function index() {
    cells.clear();
    for (const c of cars) {
      const k = Math.floor(c.s / CELL);
      (cells.get(k) ?? cells.set(k, []).get(k)).push(c);
    }
  }
  // Everyone within `reach` metres along the road.
  function near(s, reach, out = []) {
    out.length = 0;
    for (let k = Math.floor((s - reach) / CELL); k <= Math.floor((s + reach) / CELL); k++) for (const c of cells.get(k) ?? []) if (Math.abs(c.s - s) <= reach) out.push(c);
    return out;
  }
  const inLane = (c, lane) => c.lane === lane || c.want === lane;
  // The nearest vehicle ahead and behind in a lane, the player included.
  function around(car, lane, player) {
    let lead = null, tail = null, g = 1e9, b = 1e9;
    for (let k = Math.floor(car.s / CELL) - 1; k <= Math.floor(car.s / CELL) + 2; k++) for (const c of cells.get(k) ?? []) {
      if (c === car || !inLane(c, lane)) continue;
      const d = c.s - car.s;
      if (d >= 0 && d < g) (g = d), (lead = c);
      if (d < 0 && -d < b) (b = -d), (tail = c);
    }
    if (player && Math.abs(player.d - (lane + 0.5) * LANE) < LANE * 0.5 + player.w * 0.4) {
      const d = player.s - car.s;
      if (d >= 0 && d < g) (g = d), (lead = player);
      if (d < 0 && -d < b) (b = -d), (tail = player);
    }
    return { lead, tail, front: lead ? g - lead.l - car.l : 1e9, back: tail ? b - tail.l - car.l : 1e9 };
  }
  function drive(car, dt, player) {
    const t = track(), p = t.at(car.s), lanes = Math.max(1, Math.floor(p.lanes + 0.02)), rampNow = car.ramp ? ramp(p.plan, (car.s - p.plan.s0) / CHUNK) : null;
    if (car.hurt > 0) {
      // Hit: the tyres are gone from under it. Slide, spin down and stop crooked.
      car.hurt -= dt;
      car.v = Math.max(0, car.v - dt * (5 + Math.abs(car.spin) * 3));
      car.slide *= Math.exp(-1.7 * dt);
      car.spin *= Math.exp(-1.3 * dt);
      car.yaw += car.spin * dt;
      const right = t.limit(p) - car.w, d = car.d + car.slide * dt;
      if (d < -1.4 + car.w || d > right) car.slide *= -0.35;
      car.d = clamp(d, -1.4 + car.w, right);
      car.lane = car.want = clamp(Math.round(car.d / LANE - 0.5), 0, lanes - 1);
      car.brake = true;
      car.signal = 6;
      car.s += car.v * dt;
      if (car.fall) {
        // Going over: slowly at first, then all at once, with a small bounce.
        car.tip = (car.tip ?? 0) + dt * (0.5 + Math.abs(car.over) * 7);
        car.over += car.fall * car.tip * dt;
        if (Math.abs(car.over) >= 1) (car.over = car.fall), (car.tip *= -0.22);
        car.hurt = 9;
      }
      if (car.hurt <= 0) {
        car.hurt = 0;
        car.yaw = Math.atan2(Math.sin(car.yaw), Math.cos(car.yaw));
        car.slow = 6;
      }
      return;
    }
    car.yaw = damp(car.yaw, 0, 1.2, dt);
    const want = pace(car.lane, lanes, car.model, car.eager) * (car.slow > 0 ? 0.35 : 1) * (rampNow ? 0.8 : 1);
    if (car.slow > 0) car.slow -= dt;
    let { lead, front } = around(car, car.want, player);
    if (car.want !== car.lane) {
      const old = around(car, car.lane, player);
      if (old.front < front) ({ lead, front } = old);
    }
    // Intelligent Driver Model, with a comfortable brake and a hard one.
    const accel = car.model.heavy ? 1.1 : 2.2, ease = 2.6;
    let a = accel * (1 - (car.v / Math.max(1, want)) ** 4);
    if (lead) {
      const closing = car.v - lead.v, room = 2.4 + car.v * car.gap + Math.max(0, (car.v * closing) / (2 * Math.sqrt(accel * ease)));
      a -= accel * (room / Math.max(0.6, front)) ** 2;
    }
    // Something has gone wrong nearby: cover the brake.
    if (car.wary > 0) {
      car.wary -= dt;
      a -= 2.4;
    }
    a = clamp(a, -9, accel);
    car.a = damp(car.a, a, 7, dt);
    car.v = Math.max(0, car.v + car.a * dt);
    car.brake = car.a < -0.9 || (car.v < 0.6 && !!lead);
    car.s += (car.v * dt) / (1 + p.k * car.d);
    // Lanes that end, and lanes that are coned off, have to be left in good time.
    const soon = t.at(car.s + 170), lanesSoon = Math.max(1, Math.floor(soon.lanes + 0.02)) - (soon.works > 0.05 || t.at(car.s + 90).works > 0.05 ? 1 : 0), must = car.want >= lanesSoon || !!car.ramp;
    car.calm -= dt;
    if (car.change <= 0 && (must || car.calm < 0)) {
      const options = must ? [car.want - 1] : [car.want - 1, car.want + 1], cramped = lead && front < 34 && car.v < want * 0.93;
      if (must || cramped || (car.nerve > 0.75 && Math.random() < 0.3)) for (const lane of options) {
        if (lane < 0 || lane >= Math.max(1, Math.min(lanes, lanesSoon))) continue;
        const o = around(car, lane, player), safe = o.back > 7 + Math.max(0, ((o.tail?.v ?? 0) - car.v) * 2.6) && o.front > 7 + Math.max(0, (car.v - (o.lead?.v ?? 99)) * 1.6);
        if (!safe || (!must && o.front < front + 14)) continue;
        car.target = lane;
        car.change = must ? 1.1 : 1.6 + Math.random() * 0.9;
        break;
      }
      if (car.change <= 0) car.calm = must ? 0.25 : 1.5 + Math.random() * 9;
    }
    if (car.change > 0) {
      // Signal first; look again; then go.
      car.signal = car.target < car.want || car.target < car.lane ? 2 : 4;
      car.change -= dt;
      if (car.change <= 0) {
        const o = around(car, car.target, player);
        if (car.target < Math.max(1, Math.floor(p.lanes + 0.02)) && o.back > 5 + Math.max(0, ((o.tail?.v ?? 0) - car.v) * 1.6) && o.front > 5) {
          car.want = car.target;
          car.moving = 1;
          car.ramp = false;
        } else car.signal = 0;
        car.calm = 5 + Math.random() * 14;
      }
    }
    // Late for a closing lane with nowhere to go: stop rather than drive through it.
    if (must && !car.moving && !car.ramp && car.want >= Math.max(1, Math.floor(t.at(car.s + 45).lanes + 0.02)) - (t.at(car.s + 30).works > 0.1 ? 1 : 0)) car.v = Math.max(0, car.v - 7 * dt);
    let goal = (car.want + 0.5) * LANE + 0.22 * Math.sin(car.s * 0.012 + car.drift);
    if (car.ramp && rampNow) goal = p.lanes * LANE + LANE * 0.5 + rampNow.off + 0.6;
    else if (car.ramp) goal = p.lanes * LANE + LANE * 0.5;
    const before = car.d, rate = car.ramp ? 6 : 1.15;
    if (car.ramp && rampNow) car.d = goal;
    else car.d += clamp((goal - car.d) * rate, -2.1, 2.1) * dt;
    car.h_ = damp(car.h_, Math.atan2((car.d - before) / Math.max(dt, 1e-4), Math.max(car.v, 6)), 6, dt);
    if (car.moving && Math.abs(car.d - goal) < 0.5) {
      car.lane = car.want;
      car.moving = 0;
      car.signal = 0;
    }
    if (!car.moving && car.change <= 0 && !car.ramp) car.signal = 0;
  }
  function pose(car, t) {
    const way = car.way, p = t.at(car.s, way > 0 ? car.d : OPPOSITE.near - car.d), low = car.ramp ? ramp(p.plan, (car.s - p.plan.s0) / CHUNK) : null;
    car.x = p.x;
    car.y = p.y - (low ? low.low * Math.min(Math.max(p.drop, 0), 14) : 0);
    car.z = p.z;
    car.heading = p.h + (way < 0 ? Math.PI : 0) - car.h_ + car.yaw;
    car.grade = p.grade * way;
    car.bank = p.bank * way;
    car.cover = p.plan.biome === 'tunnel' ? 1 : 0;
  }
  const o = new T.Object3D(), eye = new T.Vector3();
  o.rotation.order = 'YXZ';
  function draw(camera, wet, day, tall, haze, level) {
    const t = track();
    for (const model of models) for (const b of model.batches) b.n = 0;
    camera.getWorldPosition(eye);
    let g = 0, k = 0;
    const night = 1 - day;
    const put = (car) => {
      pose(car, t);
      car.range = Math.hypot(car.x - eye.x, car.y - eye.y, car.z - eye.z);
      const lod = car.range < level[0] ? 0 : car.range < level[1] ? 1 : 2, b = car.model.batches[lod];
      o.position.set(car.x, car.y, car.z);
      const over = (car.over ?? 0) * (Math.PI / 2), low = car.h * 0.12;
      if (over) {
        // It pivots on the outside wheels until the flank meets the road.
        const lean = Math.abs(over), shift = Math.sign(over) * (car.w - Math.cos(lean) * car.w), c = Math.cos(car.heading), n_ = Math.sin(car.heading);
        o.position.x += c * shift;
        o.position.z -= n_ * shift;
        o.position.y += Math.sin(lean) * (car.w - low * 0.2);
      }
      o.rotation.set(Math.atan(car.grade), car.heading, Math.atan(car.bank) * Math.cos(car.yaw) - over);
      o.scale.setScalar(1);
      o.updateMatrix();
      if (b.n < CAP) {
        o.matrix.toArray(b.mesh.instanceMatrix.array, b.n * 16);
        car.color.toArray(b.paint.array, b.n * 4);
        b.signal.array[b.n * 2] = (car.brake ? 1 : 0) + car.signal;
        b.signal.array[b.n * 2 + 1] = car.cover;
        b.n++;
      }
      const fx = -Math.sin(car.heading), fz = -Math.cos(car.heading), facing = (eye.x - car.x) * fx + (eye.z - car.z) * fz > 0;
      const lit = Math.max(night, car.cover * 0.8, 0.12);
      if (g + 2 < MAX && (lit > 0.2 || car.brake || car.signal) && car.range > 12) for (const s of [-1, 1]) {
        const reach = facing ? car.l : -car.l, i = g * 3, j = g * 4, side = s * (car.w - 0.24), blink = car.signal && (s < 0 ? car.signal & 2 : car.signal & 4) && (performance.now() / 667) % 1 > 0.5;
        glowAt[i] = car.x + fx * reach - fz * side;
        glowAt[i + 1] = car.y + car.h * 0.44 + reach * car.grade;
        glowAt[i + 2] = car.z + fz * reach + fx * side;
        const m = facing ? 1.15 * lit : car.brake ? 1.7 : 0.62 * lit;
        glowLook.set(blink ? [2.4, 1, 0.05, 0.72] : facing ? [m, m * 0.95, m * 0.84, 0.95] : [m, m * 0.03, m * 0.015, car.brake ? 0.8 : 0.5], j);
        g++;
      }
      if (k < 64 && night > 0.3 && car.range < 170 && !car.cover) {
        const ahead_ = car.l + 9.5;
        o.position.set(car.x + fx * ahead_, car.y + car.grade * ahead_ + 0.05, car.z + fz * ahead_);
        o.scale.set(6.6, 1, 19);
        o.updateMatrix();
        beams.setMatrixAt(k++, o.matrix);
      }
    };
    for (const c of cars) put(c);
    for (const c of oncoming) put(c);
    for (const model of models) model.batches.forEach((b, i) => {
      b.mesh.count = b.n;
      b.mesh.visible = b.n > 0;
      // Only wet or polished roads need to see the traffic in the mirror.
      b.mesh.layers.set(wet > 0.05 && i > 0 ? 0 : 1);
      if (!b.n) return;
      for (const a of [b.mesh.instanceMatrix, b.paint, b.signal]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, b.n * a.itemSize);
        a.needsUpdate = true;
      }
    });
    glowGeo.setDrawRange(0, g);
    glowGeo.attributes.position.needsUpdate = glowGeo.attributes.look.needsUpdate = true;
    glowMat.uniforms.tall.value = tall;
    glowMat.uniforms.haze.value = haze;
    beams.count = k;
    beams.visible = k > 0;
    beamMat.uniforms.power.value = night;
    if (k) beams.instanceMatrix.needsUpdate = true;
  }
  let joinAt = -1;
  function update(dt, player) {
    tick++;
    index();
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i], far = Math.abs(c.s - player.s);
      // Far vehicles think less often, with the time they missed made up.
      c.lag += dt;
      if (far > 500 ? (tick + c.id) % 4 : far > 260 ? (tick + c.id) % 2 : 0) continue;
      let left = c.lag;
      c.lag = 0;
      while (left > 1e-6) {
        const d = Math.min(left, 0.05);
        drive(c, d, player);
        left -= d;
      }
      // While the player is still on the ramp, those who have gone by come round again from behind.
      if (c.s < player.s - BEHIND || c.s > player.s + (player.ramp ? 760 : ahead + 260)) retire(cars, i);
    }
    // Refill out of sight: over the horizon, or well behind if the player is slow.
    for (let n = 0; n < 3 && cars.length < target; n++) if (!spawn(player.ramp ? Math.max(4, player.s - BEHIND + 4) : player.v < 14 && Math.random() < 0.6 ? player.s - BEHIND + 4 : player.s + ahead - 40)) break;
    if (cars.length > target + 6) {
      const i = cars.findIndex((c) => c.s < player.s - 90 || c.s > player.s + 700);
      if (i >= 0) retire(cars, i);
    }
    // Somebody is waiting on the next on-ramp.
    if (target) {
      const plan = track().at(player.s + 480).plan;
      if (plan.feature === 'merge' && plan.i !== joinAt && plan.s0 > player.s + 200) {
        joinAt = plan.i;
        for (let n = 0; n < 1 + Math.min(3, target / 35); n++) {
          const s = plan.s0 + 4 + n * 22, lanes = lanesAt(s), car = dress(idle.pop() ?? {}, s, lanes, lanes);
          Object.assign(car, { ramp: true, v: 20, calm: 99, d: lanes * LANE + LANE / 2, lane: lanes, want: lanes });
          cars.push(car);
        }
      }
    }
    // The other carriageway only has to look busy.
    const across = Math.round(Math.min(46, target * 0.42));
    for (let i = oncoming.length - 1; i >= 0; i--) {
      const c = oncoming[i];
      c.s -= c.v * dt;
      if (c.s < player.s - 160 || c.s < 5) oncoming.splice(i, 1);
    }
    while (oncoming.length < across) {
      const lane = Math.floor(Math.random() * 3), fresh = !oncoming.full, s = player.s + (fresh ? Math.random() * ahead : ahead + Math.random() * 160);
      const c = dress({}, s, lane, 3, -1);
      c.v = pace(lane, 3, c.model, 1);
      if (oncoming.some((e) => e.lane === lane && Math.abs(e.s - s) < 22)) {
        if (Math.random() < 0.3) break;
        continue;
      }
      // One speed per lane, so nobody drives through anybody.
      c.v = 31 - lane * 3;
      oncoming.push(c);
    }
    oncoming.full = oncoming.length >= across;
  }
  return {
    cars, oncoming, near, update, draw, pace,
    set(name, reach) {
      target = DENSITY[name] ?? 40;
      ahead = Math.min(1500, reach);
    },
    get target() { return target; },
    // A fresh road: traffic already spread out in front, but nothing on the bumper.
    fill(s, ahead_ = 75) {
      cars.length = oncoming.length = 0;
      oncoming.full = false;
      joinAt = -1;
      for (let i = 0; i < target; i++) spawn(0, [Math.max(4, s + ahead_), s + (ahead_ < 0 ? 740 : ahead)]);
      index();
    },
    // Tell drivers behind an accident about it.
    alarm(s) {
      for (const c of cars) if (c.s < s + 10 && c.s > s - 150 && !c.hurt) c.wary = 1.2 + Math.random();
    },
    knock(car, push, side) {
      car.v = Math.max(0, car.v + push);
      car.hurt = 2.2 + Math.random() * 1.6;
      car.slide = side;
      car.spin = -side * (0.25 + Math.random() * 0.4) + (Math.random() - 0.5);
      car.change = 0;
      car.moving = 0;
      car.touched = true;
      // A hard shove sideways can put a tall vehicle on its side.
      if (car.h > 1.85 && !car.fall && Math.abs(side) > 3.4 + 9 / car.h && car.v > 9) car.fall = Math.sign(side);
    },
    clearAhead(s, room) {
      for (let i = cars.length - 1; i >= 0; i--) if (Math.abs(cars[i].s - s) < room) retire(cars, i);
      index();
    },
    dispose() {
      for (const mesh of batches) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.dispose();
      }
      for (const m of models) for (const g of m.lods) g.dispose();
      for (const x of [gloss, plain, glowGeo, glowMat, beamGeo, beamMat, beams]) x.dispose();
      glow.removeFromParent();
      beams.removeFromParent();
    },
  };
}
