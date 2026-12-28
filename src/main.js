import { loadFleet } from './systems/Fleet.js';
import { loadArsenal } from './weapons/Arsenal.js';
import { controller } from './systems/Controller.js';
import { motel } from './Motel.js';
import { menus } from './ui/Menus.js';
import { survival } from './systems/GameStateManager.js';
import * as T from 'three';
import { loadProps } from './systems/Props.js';
import { buildWorld, garage, roads, alleys } from './world.js';
import { makeCar, disposeObject } from './car.js';
import { settings } from './settings.js';
import { pipeline } from './graphics.js';
import { loadTextures } from './Textures.js';
import { loader } from './ui/Loader.js';
import { actors } from './player/PlayerAnimations.js';
import { breathe } from './systems/Pace.js';
import { title } from './title/Title.js';

const $ = (id) => document.getElementById(id);
const loadMessage = (value, message) => loader.at(value / 100, message);
// Set once the menus know what there is to mark on the small map.
let drawSpots;
function hud() {
  let lines = '';
  for (const r of roads) lines += '<path d="M' + r + ' -299V299 M-299 ' + r + 'H299"/>';
  $('streets').innerHTML =
    '<g stroke="#fff" stroke-width="15" opacity=".17">' +
    lines +
    '</g>' + alleys.map(a => `<path d="M${a.x} ${a.z-60}v120" stroke="#fff" stroke-width="4" opacity=".14"/>`).join('');
  // A single hairline sweep stands in for the rev counter.
  $('ticks').innerHTML =
    '<g fill="none" transform="rotate(141)"><circle r="109" pathLength="360" stroke="#fff" stroke-opacity=".28" stroke-dasharray="258 360"/><circle r="109" pathLength="360" stroke="#fff" stroke-width="2.4" id="rev"/></g>';
  let prev = -1;
  return (car, target) => {
    const v = Math.round(Math.abs(car.state.speed) * 2.236936);
    const { x, z } = car.pos;
    const scale = 0.6 / (1 + Math.min(100, v) * 0.006);
    $('streets').setAttribute('transform', `scale(${scale}) translate(${-x} ${-z})`);
    drawSpots?.(x, z, scale);
    const marker = $('destination');
    marker.style.display = target ? '' : 'none';
    $('routeLabel').textContent = '';
    if (target) {
      const dx = target.x - x, dz = target.z - z, distance = Math.hypot(dx, dz);
      const k = Math.min(scale, 84 / Math.max(1, distance)), here = k === scale;
      // A ring once it is on the map, an arrow at the edge until then.
      marker.children[0].style.display = here ? 'none' : '';
      marker.children[1].style.display = here ? '' : 'none';
      marker.setAttribute('transform', `translate(${dx*k} ${dz*k}) rotate(${Math.atan2(dx,-dz)*180/Math.PI})`);
      $('routeLabel').textContent = target.name + ' · ' + Math.round(distance) + ' m';
    }
    $('map')
      .querySelector('#arrow')
      .setAttribute('transform', 'rotate(' + (-car.state.yaw * 180) / Math.PI + ')');
    if (prev === v) return;
    prev = v;
    $('tips').style.opacity = v > 6 ? 0 : 1;
    $('speed').textContent = v;
    $('shift').textContent = v === 0 ? 'N' : car.state.speed < 0 ? 'R' : Math.min(7, 1 + Math.floor(v / 25));
    $('rev').setAttribute('stroke-dasharray', (v ? 72 + (v % 25) * 6.88 : 27) + ' 360');
  };
}
async function init() {
  const canvas = $('view');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) throw Error('Enable WebGL 2 to drive.');
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(56, 1, 0.11, 920);
  camera.layers.enable(1);
  const { s, toggle, panel } = settings((k) => {
    if (['quality', 'scale', 'adaptive'].includes(k)) factor = 1;
    if (
      [
        'quality',
        'scale',
        'adaptive',
        'debug',
        'skyQuality',
        'mirrorQuality',
        'ssr',
        'planar',
        'clouds',
      ].includes(k)
    )
      resize();
    if (k === 'volume') {
      game?.sound.volume(s.volume);
      title.volume(s.volume);
    }
    gfx.configure(k);
    if (k === 'fov' && game?.g.mode === 'DRIVING') car.follow(0, false, s.fov);
  });
  title.volume(s.volume);
  loadMessage(4, 'Loading the city');
  const cast = actors();
  cast.catch(() => {});
  await Promise.all([loadFleet(), loadArsenal(), loadTextures(gl), loadProps()]);
  loadMessage(18, 'Building the streets');
  await breathe();
  const world = buildWorld(scene);
  await breathe();
  const car = makeCar(scene, camera, world.boxes, world.maps),
    drawHud = hud();
  loadMessage(28, 'Lighting the streets');
  await breathe();
  const gfx = pipeline(canvas, scene, camera, world, car, s),
    keys = new Set(),
    keyboard = new Set();
  // Keep physical key state available when the gamepad releases an overlapping action.
  let game, menu;
  // The second mode, loaded the first time it is chosen and gone when left.
  let road = null, switching = false, rate = 60;
  let factor = 1,
    elapsed = 0,
    lost = false,
    frames = 0,
    total = 0,
    last = performance.now(),
    slow = 0,
    fast = 0;
  function resize() {
    camera.aspect = innerWidth / Math.max(1, innerHeight);
    camera.updateProjectionMatrix();
    if (road ? road.g.mode === 'DRIVING' : !game || game.g.mode === 'DRIVING') car.follow(0, false, s.fov);
    menu?.frame();
    gfx.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.5) * s.scale * factor);
  }
  resize();
  window.addEventListener('resize', resize);
  function step(dt) {
    if (!panel.hidden) return;
    // The garage runs its own clock while the street stands still.
    if (menu.screen) return menu.update(dt);
    if (road) return road.update(dt);
    while (dt > 1e-8) {
      const d = Math.min(dt, 1 / 120);
      game.update(d);
      menu.check();
      if (menu.screen) break;
      elapsed += d;
      dt -= d;
    }
  }
  function openSettings() {
    game?.release();
    keys.clear();
    toggle();
  }
  function draw() {
    if (switching || ['titleMenu', 'cityMenu', 'updates', 'controls'].includes(menu.screen)) return;
    if (road) {
      if (menu.screen === 'garage') gfx.render(elapsed);
      road.draw(step_, rate);
      return;
    }
    game.prepare();
    gfx.render(elapsed);
    game.draw(drawHud);
  }
  const driving = [
    'KeyW',
    'KeyS',
    'KeyA',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space',
    'ShiftLeft',
    'ShiftRight',
  ];
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || switching) return;
    const k = e.code;
    if (game && panel.hidden && (menu.screen || k === 'KeyM' || k === 'KeyI' || k === 'Escape')) {
      if (!e.repeat && menu.key(k)) e.preventDefault();
      return;
    }
    if (game && driving.includes(k) && panel.hidden) {
      e.preventDefault();
      keyboard.add(k);
      keys.add(k);
    }
    if (e.repeat || !game) return;
    if (k === 'KeyG' || (k === 'Escape' && !panel.hidden)) {
      openSettings();
      return;
    }
    if (road && panel.hidden) {
      if (k === 'KeyC' || k === 'ShiftRight') {
        car.state.cameraView = (car.state.cameraView + 1) % 4;
        car.follow(0, true, s.fov);
      } else if (k !== 'KeyF') road.command(k);
      if (k !== 'KeyF') return;
    } else if (panel.hidden) {
      if (k === 'KeyX' || game.g.mode !== 'DRIVING') {
        // Nothing but the scene listens during a quick-time moment, fullscreen included.
        const opening = ['AWAKENING', 'AMBUSH', 'PASSENGER'].includes(game.g.mode);
        game.command(k);
        if (opening) return;
        if (k !== 'KeyF') return;
      }
    } else return;
    if (k === 'KeyR' && !road) {
      keys.clear();
      car.reset();
      game.startStreet();
      car.follow(0, true, s.fov);
    }
    if (!road && game.g.mode === 'DRIVING' && (k === 'KeyC' || k === 'ShiftRight')) {
      car.state.cameraView = (car.state.cameraView + 1) % 4;
      car.follow(0, true, s.fov);
    }
    if (k === 'KeyF')
      (document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(() => {});
  });
  window.addEventListener('keyup', (e) => {
    if (!road) game?.lift(e.code);
    keyboard.delete(e.code);
    keys.delete(e.code);
  });
  window.addEventListener('blur', () => {
    keyboard.clear();
    keys.clear();
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    keys.clear();
    loader.fail('Graphics context lost · waiting for GPU');
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  const info = gfx.renderer.info;
  function profile(dt) {
    frames++;
    total += dt;
    if (total < 0.8) return;
    const fps = frames / total;
    rate = Math.round(fps);
    $('fps').textContent = Math.round(fps);
    $('metrics').textContent =
      (1000 / fps).toFixed(1) +
      ' ms · ' +
      info.render.calls +
      ' draws · ' +
      info.render.triangles.toLocaleString() +
      ' triangles · ' +
      info.memory.textures +
      ' textures · ' +
      canvas.width +
      ' × ' +
      canvas.height +
      (gfx.hdr ? '' : ' · RGBA8');
    slow = fps < 46 ? slow + 1 : 0;
    fast = fps > 57 ? fast + 1 : 0;
    if (!menu.screen && s.adaptive && panel.hidden && (slow >= 3 || fast >= 6)) {
      const next = T.MathUtils.clamp(factor + (slow ? -0.1 : 0.05), 0.6, 1);
      if (next !== factor) {
        factor = next;
        resize();
      }
      slow = fast = 0;
    }
    frames = total = 0;
  }
  let step_ = 0.016;
  const modes = {
    get road() {
      return road;
    },
    async enter() {
      if (switching) return;
      switching = true;
      const busy = [];
      try {
        loader.cover(true);
        loader.begin('highway');
        loadMessage(4, 'Leaving the city');
        await new Promise(requestAnimationFrame);
        const { unlimited } = await import('./highway/UnlimitedDrive.js');
        game.release();
        road = await unlimited({ gfx, camera, car, city: { noise: world.noise, wind: world.wind }, sound: game.sound, s, keys, menu, report: (v, text) => !lost && loadMessage(v, text) });
        // The city stops being simulated, and gives its video memory back.
        gfx.release(scene);
        document.body.dataset.place = 'highway';
        road.garage();
      } catch (e) {
        console.error(e);
        road = null;
        delete document.body.dataset.place;
        gfx.stage({ scene, world });
        menu.show('titleMenu');
        busy.push(e);
      }
      await loader.done();
      switching = false;
      last = performance.now();
      if (busy.length) game.tell('Unlimited Drive could not start');
    },
    async exit() {
      if (!road || switching) return;
      switching = true;
      loader.cover(true);
      loader.begin('city');
      loadMessage(10, 'Back to the city');
      await new Promise(requestAnimationFrame);
      const gone = road;
      road = null;
      delete document.body.dataset.place;
      gfx.stage({ scene, world });
      gone.leave();
      resize();
      loadMessage(70, 'Back to the city');
      await new Promise(requestAnimationFrame);
      // Upload what the city needs behind the cover.
      game.prepare();
      gfx.render(elapsed);
      await loader.done();
      switching = false;
      last = performance.now();
    },
  };
  function animate(now) {
    if (lost) return;
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    pollPad(Math.min(dt, 0.1));
    step_ = Math.min(dt, 0.1);
    step(step_);
    draw();
    profile(dt);
    requestAnimationFrame(animate);
  }
  // Let a local model appear on the first frame. A slow transfer can finish mid-drive.
  const vehicle = car.load(gfx.renderer, (text) => {
    $('asset').textContent = text;
  });
  loadMessage(34, 'Filling the city');
  await Promise.race([vehicle, new Promise((resolve) => setTimeout(resolve, 1800))]);
  if (lost) return;
  game = await survival(scene, camera, car, world, s, keys, panel, canvas, cast);
  // Actors, interiors and weapons arrive after the pipeline was set up.
  gfx.tune();
  menu = menus(camera, world, car, game, keys, s, openSettings, gfx.renderer, modes);
  drawSpots = menu.spots;
  // The gamepad talks to whichever mode is on.
  const play = { get g() { return (road ?? game).g; }, stick: (x, y) => (road ?? game).stick(x, y), command: (k) => (road ?? game).command(k), lift: (k) => (road ?? game).lift(k) };
  const pollPad = controller(canvas, play, menu, keys, panel, keyboard);
  window.render_game_to_text = () =>
    JSON.stringify({
      mode: panel.hidden ? menu.screen || (road ?? game).g.mode : 'settings',
      highway: road?.text(),
      garage,
      motel,
      axes: 'metres +x east, +z south. yaw 0 north, positive left',
      x: car.pos.x,
      z: car.pos.z,
      ...car.state,
      survival: game.text(),
      mph: +$('speed').textContent,
      roads,
      barriers: 299,
      underpass: 'x=0, z=-22 to -98',
      settings: s,
      antiAliasing: gfx.hdr ? s.aa : 'SMAA',
      resolution: [canvas.width, canvas.height],
      draws: info.render.calls,
      triangles: info.render.triangles,
      textures: info.memory.textures,
      geometries: info.memory.geometries,
    });
  window.advanceTime = (ms) => {
    step(ms / 1000);
    draw();
    last = performance.now();
  };
  window.addEventListener('pagehide', (e) => {
    if (e.persisted) return;
    lost = true;
    disposeObject(scene);
    world.noise.dispose();
    gfx.dispose();
  });
  // Shaders are built on the driver's own threads while the title stays usable.
  loadMessage(72, 'Preparing the graphics');
  await gfx.precompile();
  loadMessage(84, 'Waking the city');
  await game.warm(() => {
    game.prepare();
    gfx.render(elapsed);
  });
  if (lost) return;
  step(0.001);
  draw();
  await loader.done();
  last = performance.now();
  requestAnimationFrame(animate);
  opened();
}
// The title is up from the first paint. A choice made before the city is ready
// is kept, and answered the moment it is.
let chosen = null, isOpen = false;
$('titleMenu').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (isOpen || !button) return;
  e.stopImmediatePropagation();
  chosen = button;
  loader.cover(true);
}, true);
function opened() {
  isOpen = true;
  title.settled();
  chosen?.click();
}
loader.begin('boot');
title.begin();
init().catch((e) => {
  loader.fail(e.message);
  console.error(e);
});
