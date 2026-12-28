import * as T from 'three';
import { catalog } from '../systems/Fleet.js';
import { bay as buildBay } from './Bay.js';
import { effects } from './Fx.js';
import { highway, hours, skies, REACH, REBASE } from './Highway.js';
import { DENSITY, trafficManager } from './HighwayTrafficManager.js';
import { handling, lift, road as specs } from './Handling.js';
import { highwayHud } from './Hud.js';
import { cars, profile, save } from './Profile.js';
import { scoring } from './Score.js';
import { highwaySound } from './Sound.js';
import { biomes, CHUNK, EDGE, ENTRY, GORE, HIGHWAY, LANE, seedOf } from './Track.js';
import { fleet, models } from './TrafficModels.js';

// UNLIMITED DRIVE. Owns the highway, its garage and one run at a time, and
// borrows everything else: the renderer, the car, its handling and the engine.
const { clamp, damp, lerp, smoothstep } = T.MathUtils, MPH = 2.236936;
const WRECK = 9, TOUCH = 2.2;
const spots = { Downtown: 'downtown', Waterfront: 'waterfront', Bridge: 'suspension', Tunnel: 'tunnel', Industrial: 'industrial', Suburbs: 'suburban', Airport: 'airport', Elevated: 'elevated' };
const defaults = { mode: 'High Score', scoring: true, traffic: 'Normal', time: 'Night', weather: 'Clear', dynamic: false, start: 'Downtown', seed: '', assist: true, calm: false };

export async function unlimited({ gfx, camera, car, city, sound, s, keys, menu, report }) {
  const $ = (id) => document.getElementById(id), me = profile(), signal = new AbortController();
  const options = Object.assign({ ...defaults }, me.options);
  // Saved choices from another version fall back rather than break.
  if (!(options.traffic in DENSITY)) options.traffic = defaults.traffic;
  if (!(options.time in hours)) options.time = defaults.time;
  if (!(options.weather in skies)) options.weather = defaults.weather;
  if (!(options.start in spots)) options.start = defaults.start;
  const kept = { model: car.state.model, color: car.state.color, pos: car.pos.clone(), yaw: car.state.yaw, view: car.state.cameraView, stages: car.stages };
  const breathe = () => new Promise((r) => setTimeout(r));
  const g = { mode: 'GARAGE', hit: 0, hurt: 0, coins: me.credits };
  Object.defineProperty(g, 'coins', { get: () => me.credits, set: (v) => ((me.credits = v), save()) });

  report(20, 'Opening the workshop');
  await breathe();
  const shop = buildBay(city.noise, city.wind);
  report(32, 'Laying the highway');
  await breathe();
  let seed = seedOf(options.seed || 'harbor' + Math.floor(Math.random() * 1e9));
  const road = highway({ seed, start: spots[options.start], s, wind: city.wind, noise: city.noise, car });
  road.attach({ renderer: gfx.renderer, camera });
  report(45, 'Assembling the traffic');
  let made;
  for (const it = models(); ; ) {
    const r = it.next();
    if (r.done) {
      made = r.value;
      break;
    }
    await breathe();
  }
  const traffic = trafficManager({ scene: road.scene, track: () => road.track, models: made }), fx = effects(road.scene), hud = highwayHud(), noise = highwaySound(sound);
  const world = road.world, clip = [0.2, 2800];
  let t = 0, running = false, over = false, slow = 1, shake = 0, spoiled = true, bumps = 0, endAt = 0, onRamp = false, stalled = 0, saved = false, beaten = false;
  const dyn = handling(), body = { w: 1, l: 2, grip: 1 };
  const none = [];
  const player = { s: 0, d: 0, v: 0, w: 1, l: 2, yaw: 0 }, spot = { s: 0, d: 0 }, z = scoring(judged), nearby = [], ear = { x: 0, y: 0, z: 0 }, side = new T.Vector3(), jolt = new T.Vector3();

  // --- The car on this road -----------------------------------------------------
  const track = {
    grade: 0, friction: 1,
    // How much of the engine reaches the road in this gear, and none mid-change.
    pull(share) {
      const [low, high] = specs[car.state.model]?.pull ?? [1, 1];
      return lerp(low, high, share) * (shifting > 0 && low < 1 ? 0.15 : 1);
    },
    move(dt, m, u) {
      const p = road.track.at(player.s), e = onRamp ? road.track.entry(player.s) : null, off = p.h + (e ? e.turn : 0) - m.course;
      Object.assign(body, specs[car.state.model], { w: car.dims.w, l: car.dims.l, grip: u.grip });
      u.friction = this.friction;
      u.calm = options.calm;
      u.assist = options.assist && !over ? 1 : 0;
      // The yaw rate that follows the bend, and brings the nose back in line with it.
      u.guide = clamp(p.k * m.v + Math.atan2(Math.sin(off), Math.cos(off)) * 1.9, -0.6, 0.6);
      return dyn.step(dt, m, body, u);
    },
    resolve(x, z_, yaw, v, course) {
      road.track.locate(x, z_, player.s, spot);
      const e = road.track.entry(spot.s);
      if (!e || (spot.d < e.left - 1 && e.u < GORE - 2)) onRamp = false;
      else if (spot.d > e.left) onRamp = true;
      const p = road.track.at(spot.s), way_ = p.h + (onRamp ? e.turn : 0), out = { v, yaw, course, hit: false }, off = Math.atan2(Math.sin(yaw - way_), Math.cos(yaw - way_)), { w, l } = car.dims, half = w * Math.abs(Math.cos(off)) + l * Math.abs(Math.sin(off));
      // Between the ramp's own walls until the two roads meet, then across both.
      const lo = (onRamp && e.u < GORE ? e.left : -EDGE) + half + 0.05, hi = (onRamp ? e.right + 0.55 : road.track.limit(p)) - half - 0.06;
      if (onRamp) spot.s = Math.max(spot.s, ENTRY + 1 + l);
      if (spot.d < lo || spot.d > hi) {
        const right = spot.d > hi, slide = -Math.sin(course - way_) * v, into = right ? slide : -slide;
        spot.d = clamp(spot.d, Math.min(lo, hi), Math.max(lo, hi));
        if (into > 0.25) {
          const along = Math.cos(course - way_) * v, kept_ = clamp(1 - into * 0.028, 0.35, 1);
          out.v = Math.sign(along) * Math.hypot(along * kept_, 0) || 0;
          // Come off the wall at a shallow angle, nose following.
          out.course = way_ + (right ? 1 : -1) * Math.min(0.05, into * 0.006);
          out.yaw = yaw + Math.atan2(Math.sin(out.course - yaw), Math.cos(out.course - yaw)) * 0.5;
          out.hit = into > TOUCH;
          // Caught broadside by the wall, it trips and goes over.
          if (into > 15 && Math.abs(off) > 0.6) dyn.flip((right ? 1 : -1) * (2 + into * 0.12));
          dyn.r *= Math.exp(-1.5);
          contact(into, right ? 1 : -1, null);
        }
      }
      // Other people's cars.
      if (!over) for (const c of traffic.near(spot.s, 16, nearby)) {
        if (c.ramp && c.d > road.track.limit(p)) continue;
        const ds = c.s - spot.s, dd = c.d - spot.d, long = c.l + l * Math.abs(Math.cos(off)) + w * Math.abs(Math.sin(off)) - 0.12, wide = c.w + half - 0.07;
        if (Math.abs(ds) >= long || Math.abs(dd) >= wide) continue;
        const deepS = long - Math.abs(ds), deepD = wide - Math.abs(dd), closing = out.v - c.v, way = Math.sign(dd) || 1;
        if (deepD < deepS * 0.4 && deepD < 0.7) {
          // Door to door: both are pushed apart.
          const lateral = Math.max(0, -Math.sin(out.course - p.h) * out.v * way), force = lateral + Math.abs(closing) * 0.1;
          spot.d = clamp(spot.d - way * (deepD + 0.02), lo, hi);
          out.v -= Math.sign(out.v) * Math.min(2.4, force * 0.35);
          out.course = p.h + way * 0.018;
          out.yaw += Math.atan2(Math.sin(out.course - out.yaw), Math.cos(out.course - out.yaw)) * 0.4;
          if (force > 3) traffic.knock(c, clamp(closing * 0.12, -4, 4), way * (1.2 + lateral * 0.7));
          else {
            c.d += way * deepD;
            c.touched = true;
          }
          out.hit = force > TOUCH;
          contact(force, way, c);
        } else if (ds > 0 && closing > 0) {
          // Into the back of somebody: momentum is shared by weight.
          const mass = c.model.heavy ? 0.86 : 0.62;
          spot.s -= deepS + 0.02;
          out.v = c.v + closing * (1 - mass) * 0.55;
          traffic.knock(c, closing * (1 - mass) * 0.95 + 1, way * (0.4 + Math.random() * 2 + closing * 0.05));
          dyn.strike(-way * clamp(closing * 0.045, 0, 1.6));
          if (closing > 30 && c.model.heavy) dyn.flip(-way * 3);
          out.hit = true;
          contact(closing, 0, c);
        } else if (ds < 0 && closing < 0) {
          c.s -= deepS + 0.02;
          const push = -closing * 0.4;
          c.v = Math.max(0, out.v - 1);
          out.v += push;
          c.touched = true;
          out.hit = push > 1;
          contact(push, 0, c);
        }
      }
      const q = road.track.at(spot.s, spot.d);
      car.pos.set(q.x, q.y + (onRamp ? e.y : 0) + lift(dyn.roll, w, car.dims.h), q.z);
      const facing = Math.cos(off);
      this.grade = (q.grade + (onRamp ? e.grade : 0)) * facing;
      player.s = spot.s;
      player.d = spot.d;
      player.yaw = off;
      // Springs: lean away from the bend, squat and dive.
      const load = clamp((out.v - player.v) * 0.5, -0.14, 0.1), roll = clamp((car.state.steer * Math.min(Math.abs(out.v), 50)) / 50, -1, 1);
      lean.x = damp(lean.x, load * 0.16, 7, 1 / 120);
      lean.z = damp(lean.z, -roll * 0.02 * Math.min(1.5, car.dims.h / 1.3), 5, 1 / 120);
      car.root.rotation.set(Math.atan(this.grade) + lean.x, out.yaw, Math.atan(q.bank) * facing + lean.z - dyn.roll, 'YXZ');
      if (dyn.over && !tumbling) topple();
      player.v = out.v;
      return out;
    },
  };
  const lean = new T.Vector3();
  let quiet = 0, tumbling = false;
  // Rubber side up. A scored run is over; otherwise wait for it to stop.
  function topple() {
    tumbling = true;
    const { yaw, speed } = car.state, v = Math.abs(speed);
    fx.sparks(car.pos, -Math.sin(yaw) * v * 0.6, -Math.cos(yaw) * v * 0.6, 60);
    fx.debris(car.pos, -Math.sin(yaw) * v * 0.5, -Math.cos(yaw) * v * 0.5, 26);
    noise.hit(12);
    shake = 1.2;
    z.crash(true);
    traffic.alarm(player.s);
    if (options.mode === 'High Score' && !over) finish(0);
  }
  function contact(force, way, other) {
    const v = Math.max(4, Math.abs(car.state.speed)), fxx = -Math.sin(car.state.yaw), fzz = -Math.cos(car.state.yaw);
    jolt.copy(car.pos);
    if (way) jolt.addScaledVector(side.set(Math.cos(car.state.yaw), 0, -Math.sin(car.state.yaw)), way * car.dims.w);
    else jolt.addScaledVector(side.set(fxx, 0, fzz), car.dims.l);
    fx.sparks(jolt, fxx * v * 0.6, fzz * v * 0.6, force > TOUCH ? 14 + Math.min(70, force * 5) : 3);
    if (force < TOUCH) {
      if (t - quiet > 0.09) {
        quiet = t;
        noise.scrape();
      }
      shake = Math.max(shake, 0.12);
      return;
    }
    if (t - bumps < 0.28) return;
    bumps = t;
    g.hit++;
    fx.dust(jolt, fxx * v * 0.4, fzz * v * 0.4, 7);
    if (force > 5) fx.debris(jolt, fxx * v * 0.5, fzz * v * 0.5, 10 + force);
    noise.hit(force);
    shake = Math.max(shake, Math.min(1.5, 0.2 + force * 0.07));
    hud.flash(force * 0.035);
    traffic.alarm(player.s);
    if (other && Math.random() < 0.7) noise.horn(other, player);
    const hard = force >= WRECK;
    z.crash(hard);
    if (hard && options.mode === 'High Score' && !over) finish(way);
  }
  function judged({ name, points, up, lost, gap }) {
    const c = nearby.find((o) => o.startled);
    hud.call(name, points, { up, lost, gap, side: c ? Math.sign(c.d - player.d) : 0 });
    if (!lost) noise.chime(points / z.multiplier());
    if (c) {
      c.startled = false;
      if (Math.random() < 0.4) noise.horn(c, player);
    }
    if (up) hud.call(up + '× MULTIPLIER', 0);
    if (!beaten && scored() && options.mode === 'High Score' && me.best > 0 && z.score > me.best) {
      beaten = true;
      hud.call('NEW PERSONAL BEST', 0);
    }
  }
  const scored = () => options.mode === 'High Score' || options.scoring;

  // --- Gearbox --------------------------------------------------------------------
  let gear = 1, shifting = 0;
  function gearbox(dt) {
    const top = car.figures(car.stage).topMph / MPH, count = top > 70 ? 7 : top > 48 ? 6 : 5, v = Math.abs(car.state.speed), reach = (n) => top * 1.02 * (n / count) ** 0.82;
    let rev = v / reach(gear);
    shifting = Math.max(0, shifting - dt);
    if (!shifting) {
      if (rev > 0.965 && gear < count) (gear++, (shifting = specs[car.state.model]?.shift ?? 0.2), noise.gear(), car.state.gas && top > 60 && Math.random() < 0.5 && ((car.state.flare = 0.16), noise.pop()));
      else if (gear > 1 && v < reach(gear - 1) * (car.state.gas ? 0.8 : 0.66)) (gear--, (shifting = 0.12));
    }
    rev = clamp(v / reach(gear), 0, 1);
    car.state.gear = car.state.speed < -0.2 ? 'R' : gear;
    car.state.rpm = damp(car.state.rpm ?? 900, 880 + rev * 6500 * (shifting ? 0.8 : 1) + (car.state.gas ? 260 : 0), 16, dt);
    return clamp((car.state.rpm - 800) / 7000, 0, 1);
  }

  // --- Runs ---------------------------------------------------------------------------
  function choose(name) {
    if (!cars.includes(name)) name = cars[0];
    car.stages = new Map(Object.entries(me.stages));
    car.switchCar(name, catalog[name].color);
    // Its highway figures; the city's come back with the next change of car.
    for (const k of ['topMph', 'power']) if (specs[name][k]) car.dims[k] = specs[name][k];
    me.car = name;
    save();
  }
  // `lane` null puts the car on the ramp, or on the street that leads to it.
  function stand(s, lane, v) {
    const e = lane === null ? road.track.entry(s) : null, d = e ? e.mid : ((lane ?? 0) + 0.5) * LANE, p = road.track.at(s, d);
    onRamp = !!e;
    dyn.reset();
    tumbling = false;
    lean.set(0, 0, 0);
    player.s = road.view.s = s;
    player.d = d;
    player.v = v;
    player.w = car.dims.w;
    player.l = car.dims.l;
    car.face(p.h + (e ? e.turn : 0));
    car.pos.set(p.x, p.y + (e ? e.y : 0), p.z);
    car.state.speed = v;
    track.grade = p.grade + (e ? e.grade : 0);
    car.root.rotation.set(Math.atan(track.grade), car.state.yaw, 0, 'YXZ');
    car.root.updateMatrixWorld(true);
  }
  // New asphalt from the first metre. Nothing is reloaded; the batches are reused.
  function lay() {
    seed = seedOf(options.seed || 'harbor' + Math.floor(Math.random() * 1e9));
    road.rewind(seed, spots[options.start], HIGHWAY);
    spoiled = false;
  }
  // From the workshop the car rolls out onto the street and has to find the ramp.
  // A restart mid-session skips that and picks up on the highway.
  function begin(fresh = true, street = false) {
    // Restarting part-way still banks what was earned.
    if (running) settleUp();
    if (fresh && spoiled) lay();
    over = running = false;
    slow = 1;
    shake = stalled = 0;
    beaten = saved = false;
    gear = 3;
    z.reset();
    z.enabled = scored();
    hud.reset();
    fx.clear();
    road.set({ time: options.time, weather: options.weather, dynamic: options.dynamic }, true);
    traffic.set(options.traffic, (REACH[s.quality] ?? REACH.Medium)[0]);
    const lanes = Math.floor(road.track.at(HIGHWAY).lanes);
    car.ride(track);
    if (street) stand(ENTRY + 15, null, 7);
    else stand(HIGHWAY, Math.min(1, lanes - 1), Math.min(26, car.figures(car.stage).topMph / MPH / 1.3));
    while (!road.stream(1000));
    traffic.fill(player.s, street ? -200 : 75);
    joined = !street;
    road.tidy(camera);
    gfx.stage({ scene: road.scene, world, clip });
    car.follow(0, true, s.fov);
    keys.clear();
    g.mode = 'DRIVING';
    hud.show(true);
    running = true;
    spoiled = true;
  }
  let joined = true;
  function settleUp() {
    if (saved) return 0;
    saved = true;
    const pay = scored() ? Math.floor(z.score / 20) : 0, r = me.records;
    me.credits += pay;
    r.distance = Math.max(r.distance, z.metres);
    r.overtakes = Math.max(r.overtakes, z.passes);
    r.nears = Math.max(r.nears, z.nears);
    r.speed = Math.max(r.speed, z.top);
    r.combo = Math.max(r.combo, z.longest);
    if (options.mode === 'High Score') me.best = Math.max(me.best, z.score);
    save();
    return pay;
  }
  // The end of a scored run: time stretches while the car lets go of the road.
  function finish(way) {
    over = true;
    endAt = 0;
    slow = 0.22;
    if (!dyn.over) dyn.strike((way || (Math.random() < 0.5 ? -1 : 1)) * -(0.7 + Math.random() * 0.8));
    else slow = 0.4;
    keys.clear();
  }
  function results() {
    const old = me.best, pay = settleUp();
    g.mode = 'RESULTS';
    $('resTitle').textContent = z.score > old && z.score > 0 ? 'New personal best' : 'Run over';
    $('resScore').textContent = z.score.toLocaleString();
    $('resList').innerHTML = [['Best', Math.max(old, z.score).toLocaleString()], ['Distance', (z.metres / 1609.34).toFixed(2) + ' mi'], ['Time', hud.clock(z.time)], ['Overtakes', z.passes], ['Near misses', z.nears], ['Longest combo', z.longest], ['Top speed', Math.round(z.top * MPH) + ' mph'], ['Credits earned', '+' + pay.toLocaleString()]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
    noise.hush();
    menu.show('results');
  }
  function reset() {
    // Back on the road in the nearest lane, with room to get going.
    const lanes = Math.max(1, Math.floor(road.track.at(player.s).lanes)), lane = clamp(Math.round(player.d / LANE - 0.5), 0, lanes - 1);
    traffic.clearAhead(player.s + 20, 60);
    if (onRamp) stand(player.s, null, 8);
    else stand(player.s, lane, 18);
    car.follow(0, true, s.fov);
    z.crash(true);
  }
  function garage() {
    if (running) settleUp();
    running = false;
    over = false;
    slow = 1;
    noise.hush();
    hud.show(false);
    car.ride(null);
    car.state.rpm = undefined;
    car.state.speed = 0;
    g.mode = 'GARAGE';
    car.pos.set(32, 0.14, -180);
    car.root.rotation.set(0, -Math.PI / 2, 0, 'YXZ');
    car.state.yaw = -Math.PI / 2;
    gfx.stage({ scene: shop.scene, world: shop.world });
    menu.garage(host);
  }

  // --- The garage screen's extra sections ------------------------------------------------
  const icons = {
    car: '<path d="M3 21V17L10 15 15 9H29L35 15 41 17V21H37M31 21H15M9 21H3"/><circle cx="12" cy="21" r="3"/><circle cx="34" cy="21" r="3"/>',
    free: '<path d="M6 30 18 4M38 30 26 4M22 6V11M22 15V20M22 24V30"/>',
    score: '<path d="M6 28V20H14V28M18 28V10H26V28M30 28V15H38V28M3 28H41"/>',
    cars: '<path d="M12 4V12M12 15V23M22 8V16M22 19V27M32 4V10M32 15V21"/>',
    night: '<path d="M27 5A12 12 0 1 0 35 23 10 10 0 0 1 27 5Z"/>', sunrise: '<path d="M4 26H40M10 26A12 12 0 0 1 34 26M22 5V10M7 13 10 16M37 13 34 16"/>', day: '<circle cx="22" cy="17" r="7"/><path d="M22 3V6M22 28V31M8 17H5M39 17H36M12 7 14 9M32 27 30 25M32 7 30 9M12 27 14 25"/>', sunset: '<path d="M4 26H40M10 26A12 12 0 0 1 34 26M22 10V4M19 7 22 10 25 7"/>',
    clear: '<circle cx="22" cy="17" r="8"/>', rain: '<path d="M12 18A7 7 0 0 1 14 5 9 9 0 0 1 31 8 6 6 0 0 1 32 18ZM15 23 13 29M23 23 21 29M31 23 29 29"/>', fog: '<path d="M6 9H34M10 15H40M4 21H32M12 27H38"/>', storm: '<path d="M12 18A7 7 0 0 1 14 5 9 9 0 0 1 31 8 6 6 0 0 1 32 18M23 13 18 22H24L20 31"/>',
    sign: '<path d="M6 6H38V20H6ZM14 20V31M30 20V31M12 13H28M25 10 28 13 25 16"/>', wheel: '<circle cx="22" cy="17" r="13"/><circle cx="22" cy="17" r="4"/><path d="M9 17H18M26 17H35M22 21V30"/>',
  };
  const pic = (k) => `<svg viewBox="0 0 44 34" aria-hidden="true">${icons[k]}</svg>`;
  const change = (patch, redraw) => {
    Object.assign(options, patch);
    me.options = { ...options };
    save();
    redraw(true);
  };
  const title = (n) => (n === 'Lamborghini' ? 'Huracán' : n === 'Audi' ? 'Audi S3' : n);
  const host = {
    g, sound, shutter: shop.shutter, quick: true, first: 'Drive', leaveLabel: 'Start driving', currency: 'credits', kept: 'Parts stay with the car',
    sections: ['Drive', 'Cars'],
    title: () => title(car.state.model),
    tabs: { Drive: ['Mode', 'Traffic', 'Time', 'Weather', 'Route', 'Assists'], Cars: ['Collection'] },
    cards(section, tab, card, redraw, note) {
      if (section === 'Cars') {
        for (const name of cars) {
          card(title(name), (specs[name].topMph ?? catalog[name].topMph) + ' mph', pic('car'), name === car.state.model, () => {
            choose(name);
            sound.cue('latch');
            redraw(true, true);
          });
        }
        return;
      }
      const pick = (key, list) => list.forEach(([value, text, icon]) => card(value, text, pic(icon), options[key] === value, () => change({ [key]: value }, redraw)));
      const toggle = (key, name, on, off, icon) => card(name, options[key] ? on : off, pic(icon), !!options[key], () => change({ [key]: !options[key] }, redraw));
      if (tab === 'Mode') {
        pick('mode', [['High Score', 'A big crash ends the run', 'score'], ['Free Drive', 'Crash and carry on', 'free']]);
        if (options.mode === 'Free Drive') toggle('scoring', 'Scoring', 'On', 'Off', 'score');
      }
      if (tab === 'Traffic') pick('traffic', Object.entries(DENSITY).map(([k, n]) => [k, n ? 'About ' + n + ' cars' : 'Nobody', 'cars']));
      if (tab === 'Time') {
        pick('time', [['Night', 'City lights', 'night'], ['Sunrise', 'Low and cool', 'sunrise'], ['Day', 'Clear view', 'day'], ['Sunset', 'Low and warm', 'sunset']]);
        toggle('dynamic', 'Changing', 'Time and weather move', 'Stays as set', 'day');
      }
      if (tab === 'Weather') {
        pick('weather', [['Clear', 'Dry road', 'clear'], ['Rain', 'Less grip', 'rain'], ['Fog', 'Short sight', 'fog'], ['Thunderstorm', 'Least grip', 'storm']]);
        toggle('dynamic', 'Changing', 'Time and weather move', 'Stays as set', 'day');
      }
      if (tab === 'Route') {
        pick('start', Object.entries(spots).map(([k, id]) => [k, 'Start here', 'sign']));
        const box = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'text', maxLength: 16, value: options.seed, placeholder: 'Random', spellcheck: false });
        box.className = 'seed';
        box.append(input, Object.assign(document.createElement('span'), { innerHTML: 'Route code<small>Same code, same road</small>' }));
        input.onkeydown = (e) => {
          e.stopPropagation();
          if (e.key === 'Enter' || e.key === 'Escape') input.blur();
        };
        input.oninput = () => {
          options.seed = input.value.trim();
          me.options = { ...options };
          save();
        };
        $('strip').append(box);
      }
      if (tab === 'Assists') {
        toggle('assist', 'Lane assist', 'Follows the bends', 'You do the steering', 'wheel');
        toggle('calm', 'Stability control', 'Hard to spin', 'Tyres can let go', 'car');
      }
    },
    tuned() {
      me.stages = Object.fromEntries(car.stages);
      save();
    },
    leave() {
      begin(true, true);
      menu.show(null);
    },
  };

  // --- Loading -------------------------------------------------------------------------------
  report(62, 'Lighting the expressway');
  await breathe();
  car.state.cameraView = 1;
  choose(me.car);
  road.set({ time: options.time, weather: options.weather, dynamic: options.dynamic }, true);
  stand(HIGHWAY, 1, 0);
  while (!road.stream(40)) await breathe();
  traffic.set(options.traffic, 1200);
  traffic.fill(HIGHWAY);
  // Every district is drawn once behind the cover, so none of them stutters
  // when it first comes over the horizon.
  report(76, 'Rehearsing every district');
  gfx.stage({ scene: road.scene, world, clip });
  car.ride(track);
  const shots = new Set(['downtown']);
  for (let i = 0, seen = 0; i < 120 && shots.size < Object.keys(biomes).length; i++) {
    const plan = road.track.chunk(i);
    if (shots.has(plan.biome)) continue;
    shots.add(plan.biome);
    road.view.s = plan.s0 + 150;
    stand(plan.s0 + 150, 0, 0);
    while (!road.stream(40)) await breathe();
    road.tidy(camera);
    road.weather(0.01, 0);
    car.follow(0, true, 56);
    traffic.fill(road.view.s, 20);
    traffic.draw(camera, 1, 0, 1080, 0, [60, 200]);
    fx.sparks(car.pos, 0, 0, 20);
    fx.update(t, 1080);
    gfx.render(t);
    report(76 + ++seen * 2.4, biomes[plan.biome].name);
    await breathe();
    if (road.track.chunk(i).s0 > 30000) break;
  }
  spoiled = true;
  road.trim();

  const api = {
    g, options, z, traffic, road, player, fx, begin, garage, reset, results, host, choose,
    get over() { return over; },
    get radio() { return noise.playing; },
    // Further along the same road, for looking around and for tests.
    jump(metres) {
      road.track.at(player.s + metres);
      stand(player.s + metres, 1, 26);
      while (!road.stream(1000));
      traffic.fill(player.s);
      road.set({ time: options.time, weather: options.weather, dynamic: options.dynamic }, true);
      car.follow(0, true, s.fov);
    },
    // The steps a frame is made of. Physics runs at 120 Hz like the city's.
    update(dt) {
      if (!running) return;
      const real = dt;
      dt *= slow;
      t += dt;
      player.w = car.dims.w;
      player.l = car.dims.l;
      track.friction = road.sky.grip;
      const from = player.s;
      const pedals = over ? new Set(['Space']) : keys;
      for (let left = dt; left > 1e-8; left -= 1 / 120) car.update(Math.min(left, 1 / 120), pedals);
      player.ramp = onRamp;
      if (!joined && !onRamp && player.s > ENTRY + 340) {
        joined = true;
        hud.call('ON THE HIGHWAY', 0);
      }
      // On its roof in Free Drive: give it a moment, then set it back on the road.
      if (dyn.over && !over && dyn.rest > 0.9) reset();
      road.view.s = player.s;
      road.view.d = player.d;
      // Slide the world back before single precision starts to matter.
      if (Math.hypot(car.pos.x, car.pos.z) > REBASE) {
        const { x, z: z_ } = car.pos;
        road.rebase(x, z_);
        fx.rebase(x, z_);
        car.pos.x = car.pos.z = 0;
        camera.position.x -= x;
        camera.position.z -= z_;
        camera.updateMatrixWorld(true);
        car.root.updateMatrixWorld(true);
        gfx.rebase(x, z_);
      }
      traffic.update(dt, player);
      traffic.near(player.s, 40, nearby);
      if (!over) z.step(dt, player, onRamp ? none : nearby, player.s - from);
      const speed = Math.abs(car.state.speed);
      road.weather(dt, speed, () => noise.thunder());
      road.stream(speed > 60 ? 2.6 : 1.8);
      car.follow(dt, false, s.fov);
      // Shake: a tremor that grows with speed, and whatever we just hit.
      shake *= Math.exp(-4.2 * real);
      const hum = Math.max(0, speed - 42) * 0.00022 * s.bob, k = shake * 0.11 + hum;
      if (k > 0.0004) {
        camera.position.x += Math.sin(t * 61) * k;
        camera.position.y += Math.sin(t * 73 + 1) * k * 0.8;
        camera.rotateZ(Math.sin(t * 47 + 2) * k * 0.12);
      }
      if (over) {
        // Swing out and round as the car comes to rest.
        endAt += real;
        const u = smoothstep(endAt, 0, 2.6), a = car.state.yaw + u * 1.5, r = 6.5 + u * 3.4;
        camera.position.lerp(jolt.set(car.pos.x + Math.sin(a) * r, car.pos.y + 1.4 + u * 1.7, car.pos.z + Math.cos(a) * r), 1 - Math.exp(-3 * real));
        const p = road.track.at(player.s), limit = onRamp ? 99 : road.track.limit(p) - 0.6, loc = road.track.locate(camera.position.x, camera.position.z, player.s, { s: 0, d: 0 }), d = clamp(loc.d, -1, limit);
        const q = road.track.at(loc.s, d);
        if (!onRamp) {
          camera.position.x = q.x;
          camera.position.z = q.z;
        }
        camera.lookAt(car.pos.x, car.pos.y + 0.6, car.pos.z);
        slow = damp(slow, 0.55, 0.5, real);
        if (endAt > (dyn.over ? 4.4 : 2.7)) {
          running = false;
          results();
          return;
        }
      }
      // Spray, dust and smoke from the pool.
      const wet = road.sky.wet * road.sky.open;
      if (wet > 0.25) for (const c of nearby) if (c.v > 12 && Math.random() < dt * 26) fx.mist({ x: c.x + Math.sin(c.heading) * c.l, y: c.y, z: c.z + Math.cos(c.heading) * c.l }, -Math.sin(c.heading) * c.v, -Math.cos(c.heading) * c.v, c.model.heavy ? 1.6 : 0.5);
      if (Math.abs(car.state.slip || 0) > 4 && speed > 9 && wet < 0.3 && Math.random() < dt * 60) fx.dust(jolt.set(car.pos.x + Math.sin(car.state.yaw) * 1.6, car.pos.y, car.pos.z + Math.cos(car.state.yaw) * 1.6), -Math.sin(car.state.yaw) * speed * 0.4, -Math.cos(car.state.yaw) * speed * 0.4, 1, 0.7, 1.1);
      for (const c of nearby) if (c.hurt > 0 && c.v > 3 && Math.random() < dt * 24) fx.dust({ x: c.x, y: c.y, z: c.z }, 0, 0, 1, 0.55, 1.2);
      if (Math.random() < dt * 2.2) for (const c of road.chunks.values()) for (const p of c.smoke) if (Math.random() < 0.5) fx.smoke({ x: p.x + c.group.position.x, y: p.y, z: p.z + c.group.position.z });
      api.rev = gearbox(dt);
      // Shown only when it matters: stopped sideways or pinned.
      stalled = speed < 1.5 && !over ? stalled + dt : 0;
      const now = road.track.at(player.s), sectioned = biomes[now.plan.biome].sea || now.plan.biome === 'elevated';
      if (sectioned) noise.joint(player.s, speed, car.dims.l * 1.3);
      const tunnel = road.sky.cover;
      noise.update({ me: player, cars: traffic.cars.concat(traffic.oncoming), speed, cover: tunnel, rain: road.sky.rain, wet: road.sky.wet, active: true, listener: Object.assign(ear, { x: camera.position.x, y: camera.position.y, z: camera.position.z }), right: side.set(1, 0, 0).applyQuaternion(camera.quaternion) });
      // Speed itself, kept to the edges of the picture.
      const rush = smoothstep(speed, 40, 95);
      road.sky.radial = rush * 0.03;
      road.sky.motion = s.quality === 'Low' ? 0 : smoothstep(speed, 22, 70) * 0.85;
    },
    draw(dt, fps) {
      car.furnish(camera, g.mode === 'GARAGE' ? 1 : road.scene.userData.daylight ?? 0);
      if (g.mode === 'GARAGE') return sound.engine(car.state, false);
      const wet = road.sky.wet, day = road.scene.userData.daylight, tall = gfx.renderer.domElement.height;
      road.tidy(camera);
      const near = s.quality === 'High' ? [58, 190] : s.quality === 'Low' ? [22, 90] : [42, 150];
      traffic.draw(camera, Math.max(wet, road.sky.cover), day, tall, 0.0006 + road.now.fog * 0.5, near);
      fx.update(t, tall);
      gfx.render(t);
      const live = running && !document.body.dataset.screen;
      sound.engine(car.state, live);
      if (!live) noise.hush();
      const plan = road.track.at(player.s).plan;
      hud.draw(dt, { z, best: me.best, scored: scored(), track: road.track, me: player, cars: traffic.cars, gear: car.state.speed < -0.5 ? 'R' : car.state.speed < 0.5 ? 'N' : gear, rpm: api.rev ?? 0, mph: Math.abs(car.state.speed) * MPH, fps, where: onRamp ? (player.s < ENTRY + 95 ? 'Highway on-ramp ahead' : 'On-ramp · merge left') : biomes[plan.biome].name });
      $('stuck').hidden = !(stalled > 2.2 && live);
    },
    command(k) {
      if (g.mode !== 'DRIVING' || over) return;
      if (k === 'KeyR') (options.mode === 'High Score' ? begin() : reset());
      if (k === 'KeyB') noise.radio(!noise.playing);
    },
    lift() {},
    stick(dx) {
      if (keys.has('ShiftLeft')) car.pan(dx * 360);
    },
    // Put the city back exactly as it was and let every buffer here go.
    leave() {
      if (running || over) settleUp();
      running = false;
      signal.abort();
      noise.hush();
      noise.dispose();
      hud.show(false);
      menu.garage(null);
      sound.engine(car.state, false);
      car.ride(null);
      car.state.rpm = undefined;
      car.stages = kept.stages;
      car.switchCar(kept.model, kept.color);
      car.pos.copy(kept.pos);
      car.face(kept.yaw);
      car.root.rotation.set(0, kept.yaw, 0, 'YXZ');
      Object.assign(car.state, { speed: 0, cameraView: kept.view, hit: false });
      traffic.dispose();
      fx.dispose();
      road.dispose();
      shop.dispose();
    },
    dyn,
    get onRamp() { return onRamp; },
    text: () => ({ mode: g.mode, model: car.state.model, s: +player.s.toFixed(1), d: +player.d.toFixed(2), v: +car.state.speed.toFixed(2), score: z.score, chain: z.chain, passes: z.passes, nears: z.nears, cars: traffic.cars.length, across: traffic.oncoming.length, origin: { ...road.track.origin }, over, ...road.stats() }),
  };
  $('quit2').addEventListener('click', () => menu.pause(), { signal: signal.signal });
  $('tune2').addEventListener('click', () => menu.settings(), { signal: signal.signal });
  return api;
}
