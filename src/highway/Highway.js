import * as T from 'three';
import { CHUNK, makeTrack } from './Track.js';
import { shared } from './Shaders.js';
import { builder } from './Chunks.js';
import { library } from './Library.js';

// The highway as a stage for the renderer: road laid ahead and lifted behind,
// the six real lamps nearest the car, the sea, the sky and the mirror.
const { clamp, damp, lerp, smoothstep } = T.MathUtils;
export const REACH = { Low: [1200, 300], Medium: [1800, 400], High: [2400, 450] };
export const REBASE = 1000;
export const hours = { Night: [0, 0], Sunrise: [0.4, 1], Day: [1, 0], Sunset: [0.34, 1] };
export const skies = {
  Clear: { wet: 0, rain: 0, fog: 0, coverage: 0.3, density: 0.7, storm: 0, grip: 1 },
  Rain: { wet: 1, rain: 1, fog: 0.0016, coverage: 0.86, density: 1.5, storm: 0, grip: 0.76 },
  Fog: { wet: 0.25, rain: 0, fog: 0.0105, coverage: 0.7, density: 1, storm: 0, grip: 0.92 },
  Thunderstorm: { wet: 1, rain: 1.8, fog: 0.0026, coverage: 0.95, density: 2.2, storm: 1, grip: 0.68 },
};
export function highway({ seed, start, s, wind, noise, car }) {
  const scene = new T.Scene(), lib = library(wind), chunks = new Map(), build = builder(lib);
  let track = makeTrack(seed, start);
  scene.background = new T.Color();
  const view = { s: 0, d: 0, plan: null };
  // --- Lights ------------------------------------------------------------------
  const pool = Array.from({ length: 6 }, () => {
    const l = new T.PointLight(0xffc88a, 0, 34, 2);
    scene.add(l);
    return l;
  });
  const shafts = pool.map(() => new T.Vector4());
  shared.lampData.value = shafts;
  const near = [];
  function lights(target, t, day) {
    near.length = 0;
    for (const c of chunks.values()) if (Math.abs(c.plan.s0 + CHUNK / 2 - view.s) < CHUNK) for (const l of c.lamps) {
      const x = c.group.position.x + l.p.x, z = c.group.position.z + l.p.z;
      near.push({ x, y: l.p.y, z, range: (x - target.x) ** 2 + (z - target.z) ** 2, flood: l.flood });
    }
    near.sort((a, b) => a.range - b.range);
    const limit = near[6]?.range ?? 1e9;
    pool.forEach((l, i) => {
      const o = near[i];
      if (!o || day > 0.9) return void ((l.intensity = 0), shafts[i].set(0, -50, 0, 0));
      const fade = smoothstep(limit - o.range, 0, 260) * (1 - 0.96 * day) * lerp(1, 0.1, sky.cover);
      l.position.set(o.x, o.y - 0.3, o.z);
      l.color.set(o.flood ? 0xffb9a0 : 0xffc88a);
      l.distance = o.flood ? 46 : 34;
      l.intensity = (o.flood ? 420 : 190) * fade;
      shafts[i].set(o.x, o.y, o.z, fade);
    });
  }
  // --- Sea -----------------------------------------------------------------------
  const sea = new T.Mesh(new T.PlaneGeometry(6400, 6400, 24, 24).rotateX(-Math.PI / 2), lib.mats.sea);
  sea.layers.set(1);
  sea.frustumCulled = false;
  scene.add(sea);
  // --- Weather ---------------------------------------------------------------------
  const sky = {
    dusk: 0, exposure: 1, sun: 1, moon: 0.34, glow: 0.3, above: 0x8494b4, below: 0x7a5c44, clearness: 0.5, fog: new T.Color(0, 0, 0), coverage: 0.4, cloudDensity: 1, strike: 0, wet: 0, rain: 0, open: 1, cover: 0, radial: 0, motion: 0, grip: 1,
  };
  const now = { level: 0, dusk: 0, ...skies.Clear }, dynamic = { t: 0, hour: 0, sky: 0 };
  const cycle = ['Night', 'Sunrise', 'Day', 'Sunset'], drifts = ['Clear', 'Clear', 'Rain', 'Clear', 'Fog', 'Clear', 'Thunderstorm', 'Rain'];
  let options = { time: 'Night', weather: 'Clear', dynamic: false }, thunder = -1, flash = 0, adapted = 0;
  function set(next, snap) {
    options = { ...options, ...next };
    dynamic.t = 0;
    dynamic.hour = cycle.indexOf(options.time);
    dynamic.sky = Math.max(0, drifts.indexOf(options.weather));
    if (snap) weather(1e6, 0);
  }
  function weather(dt, speed, onThunder) {
    if (options.dynamic) {
      dynamic.t += Math.min(dt, 1);
      // A quarter of the day lasts two minutes; the sky changes its mind a little faster.
      if (dynamic.t > 95) {
        dynamic.t = 0;
        dynamic.sky = (dynamic.sky + 1) % drifts.length;
        if (dynamic.sky % 2 === 0 || drifts[dynamic.sky] === 'Clear') dynamic.hour = (dynamic.hour + 1) % 4;
      }
    }
    const [level, dusk] = hours[options.dynamic ? cycle[dynamic.hour] : options.time], w = skies[options.dynamic ? drifts[dynamic.sky] : options.weather], rate = dt > 100 ? 1e6 : 0.09;
    now.level = damp(now.level, level, rate, dt);
    now.dusk = damp(now.dusk, dusk, rate, dt);
    for (const k in w) now[k] = damp(now[k], w[k], rate * 1.6, dt);
    const { level: day } = now, night = 1 - smoothstep(day, 0.04, 0.5);
    scene.userData.daylight = day;
    // Tunnels: the eye opens up inside and is dazzled for a moment on the way out.
    const p = track.at(view.s + clamp(speed * 0.25, 4, 24)), inside = p.plan.biome === 'tunnel' ? (p.plan.first ? smoothstep(view.s - p.plan.s0, -12, 22) : 1) * (p.plan.last ? 1 - smoothstep(view.s - p.plan.s0, CHUNK - 26, CHUNK - 4) : 1) : 0;
    sky.cover = damp(sky.cover, inside, 9, dt);
    adapted = damp(adapted, inside, inside > adapted ? 1.1 : 1.7, dt);
    sky.exposure = lerp(1, 1.36, night) * lerp(1, lerp(1.7, 1.02, night), adapted) * lerp(1, 0.86, now.fog * 60 * day);
    sky.sun = lerp(1, 0.24, clamp(now.coverage * 1.7 - 0.75, 0, 1)) * (1 - 0.94 * sky.cover);
    sky.dusk = now.dusk;
    sky.open = 1 - smoothstep(sky.cover, 0.3, 0.8);
    sky.wet = now.wet;
    sky.rain = now.rain;
    sky.grip = lerp(now.grip, 1, sky.cover * 0.8);
    sky.coverage = now.coverage;
    sky.cloudDensity = now.density;
    sky.clearness = 0.42 * (1 - 0.7 * sky.cover);
    sky.fog.setRGB(now.fog, now.fog * 1.02, now.fog * 1.05).multiplyScalar(1 - 0.8 * sky.cover);
    sky.glow = lerp(0.2, 0.92, night) * (1 - 0.3 * sky.cover);
    sky.moon = 0.44 * (1 - sky.cover);
    // Lightning, and the crack that follows it.
    flash = Math.max(0, flash - dt * 3.2);
    if (now.storm > 0.5 && dt < 1 && Math.random() < dt * 0.11) {
      flash = 1;
      thunder = 0.5 + Math.random() * 2.2;
    }
    sky.strike = flash > 0 ? flash * Math.max(0, Math.sin(flash * 38)) * (1 - sky.cover * 0.95) : 0;
    if (thunder > 0 && (thunder -= dt) <= 0) onThunder?.();
    shared.wet.value = now.wet;
    shared.rainfall.value = Math.min(1, now.rain) * sky.open;
    shared.night.value = night;
    shared.dusk.value = now.dusk;
    const angle = (s.sun * Math.PI) / 180;
    shared.sunward.value.set(Math.sin(angle), lerp(0.1, 0.72, day), -Math.cos(angle)).normalize();
    lib.daylight(1 - night);
  }
  Object.assign(scene.userData, { sky, daylight: 0, flash: { intensity: 0, position: new T.Vector3() }, target: car.pos });

  // --- Streaming ------------------------------------------------------------------
  let job = null, longest = 0;
  const reach = () => REACH[s.quality] ?? REACH.Medium;
  function settle(c) {
    c.group.position.set(c.anchor.x - track.origin.x, 0, c.anchor.z - track.origin.z);
    c.group.updateMatrixWorld(true);
  }
  function adopt(c) {
    settle(c);
    chunks.set(c.i, c);
    scene.add(c.group);
  }
  function wanted() {
    const [ahead, behind] = reach(), first = Math.max(0, Math.floor((view.s - behind) / CHUNK)), last = Math.floor((view.s + ahead) / CHUNK);
    for (const [i, c] of chunks) if (i < first || i > last + 1) {
      c.free();
      chunks.delete(i);
    }
    track.prune(first - 1);
    // Nearest first, so a hole can never open in front of the car.
    const here = Math.floor(view.s / CHUNK);
    for (let i = here; i <= last; i++) if (!chunks.has(i)) return i;
    for (let i = here - 1; i >= first; i--) if (!chunks.has(i)) return i;
    return null;
  }
  // Lay road for at most `budget` milliseconds. Returns true when all is in place.
  function stream(budget) {
    const until = performance.now() + budget;
    for (;;) {
      if (!job) {
        const i = wanted();
        if (i === null) return true;
        job = { i, steps: build.build(track.chunk(i)) };
      }
      const t = performance.now(), r = job.steps.next();
      longest = Math.max(longest, performance.now() - t);
      if (r.done) {
        adopt(r.value);
        job = null;
      }
      if (performance.now() > until) return false;
    }
  }
  function tidy(camera) {
    for (const c of chunks.values()) {
      const gap = Math.max(c.plan.s0 - view.s, view.s - c.plan.s0 - CHUNK);
      c.detail.visible = gap < (s.quality === 'High' ? 420 : s.quality === 'Low' ? 120 : 270);
      c.group.visible = gap < reach()[0] + CHUNK;
    }
    sea.position.set(Math.round(camera.position.x / 50) * 50, 0, Math.round(camera.position.z / 50) * 50);
  }

  // --- Mirror -----------------------------------------------------------------------
  // The road's own plane under the car, tilt and all, reflected for wet asphalt.
  const reflected = new T.PerspectiveCamera(), plane = new T.Plane(), flip = new T.Matrix4(), n = new T.Vector3(), ground = new T.Vector3(), roads = [];
  let gfx = null;
  function reflect(t, target) {
    shared.clock.value = t;
    shared.carInverse.value.copy(car.root.matrixWorld).invert();
    const strength = s.planar ? Math.max(smoothstep(now.wet, 0.05, 0.4), sky.cover * 0.8) : 0;
    shared.mirrorOn.value = strength;
    shared.mirrorMap.value = target.texture;
    if (strength < 0.02 || !gfx) return;
    const { renderer, camera } = gfx, p = track.at(view.s + 18, view.d);
    n.set(p.grade * Math.sin(p.h) - p.bank * Math.cos(p.h), 1, p.grade * Math.cos(p.h) + p.bank * Math.sin(p.h)).normalize();
    plane.setFromNormalAndCoplanarPoint(n, ground.set(p.x, p.y, p.z));
    const { x, y, z } = n, w = plane.constant;
    flip.set(1 - 2 * x * x, -2 * x * y, -2 * x * z, -2 * x * w, -2 * x * y, 1 - 2 * y * y, -2 * y * z, -2 * y * w, -2 * x * z, -2 * y * z, 1 - 2 * z * z, -2 * z * w, 0, 0, 0, 1);
    reflected.matrixAutoUpdate = false;
    reflected.matrixWorldAutoUpdate = false;
    // A reflected camera is left-handed; mirroring its x axis as well turns it
    // back, and the lookup undoes that by using the same matrices.
    reflected.matrixWorld.copy(flip).multiply(camera.matrixWorld).multiply(mirrorX);
    reflected.matrixWorldInverse.copy(reflected.matrixWorld).invert();
    reflected.projectionMatrix.copy(camera.projectionMatrix);
    reflected.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    shared.reflectionVP.value.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse);
    clip[0].copy(plane);
    clip[0].constant -= 0.04;
    renderer.clippingPlanes = clip;
    roads.length = 0;
    for (const c of chunks.values()) c.group.traverseVisible((o) => o.userData.road && roads.push(o));
    for (const o of roads) o.visible = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, reflected);
    for (const o of roads) o.visible = true;
    renderer.clippingPlanes = none;
  }
  const mirrorX = new T.Matrix4().makeScale(-1, 1, 1), clip = [new T.Plane()], none = [];

  const world = {
    lights: { shafts, update: (target, t, day) => lights(target, t, day) },
    beacon: { position: new T.Vector3(0, -99, 0), intensity: 0 },
    halo: { opacity: 0 }, noise, road: { material: {}, visible: true }, wind, architectureLOD() {}, reflect, fx: null,
  };
  return {
    scene, world, lib, sky, chunks, view, set, weather, stream, tidy,
    get track() { return track; },
    get now() { return now; },
    get options() { return options; },
    stats: () => ({ chunks: chunks.size, kept: track.kept, batches: build.made, longest: +longest.toFixed(1) }),
    attach: (o) => (gfx = o),
    // Slide everything back towards zero. Only x and z ever grow.
    rebase(x, z) {
      track.origin.x += x;
      track.origin.z += z;
      for (const c of chunks.values()) settle(c);
      shared.drift.value.x += x;
      shared.drift.value.z += z;
    },
    // Forget the road and start another, without letting go of any batch.
    rewind(seed, start, at = 0) {
      for (const c of chunks.values()) c.free();
      chunks.clear();
      job = null;
      track = makeTrack(seed, start);
      view.s = at;
      longest = 0;
      const p = track.chunk(Math.floor(at / CHUNK)).samples[0];
      track.origin.x = p.x;
      track.origin.z = p.z;
      shared.drift.value.set(0, 0, 0);
    },
    trim: () => build.trim(),
    dispose() {
      for (const c of chunks.values()) c.free();
      chunks.clear();
      build.dispose();
      lib.dispose();
      sea.geometry.dispose();
      for (const l of pool) l.dispose();
      shared.mirrorMap.value = null;
    },
  };
}
