import { motel } from './Motel.js';
import { menus } from './ui/Menus.js';
import { survival } from './systems/GameStateManager.js';
import * as T from 'three';
import { buildWorld, garage, roads } from './world.js';
import { makeCar, disposeObject } from './car.js';
import { settings } from './settings.js';
import { pipeline } from './renderer.js';

const $ = (id) => document.getElementById(id);
function loadMessage(value, message) {
  $('loading').hidden = false;
  $('loading').querySelector('progress').value = value;
  $('loading').querySelector('span').textContent = message;
}
function hud() {
  let lines = '';
  for (const r of roads) lines += '<path d="M' + r + ' -299V299 M-299 ' + r + 'H299"/>';
  $('streets').innerHTML =
    '<g stroke="#bac9df" stroke-width="20" opacity=".42">' +
    lines +
    '</g><g stroke="#ebf1ff" stroke-width="1.2" opacity=".5">' +
    lines +
    '</g>';
  let ticks = '';
  for (let i = 0; i <= 64; i++) {
    const a = -129 + (i * 258) / 64,
      major = i % 8 === 0;
    ticks +=
      '<g transform="rotate(' +
      a +
      ')"><path stroke="' +
      (i >= 56 ? '#ff5048' : major ? 'white' : '#dbe2ecaa') +
      '" stroke-width="' +
      (major ? 2.4 : 1.3) +
      '" d="M0 -102V-' +
      (major ? 90 : 96) +
      '"/>';
    if (major)
      ticks +=
        '<text text-anchor="middle" transform="translate(0 -80) rotate(' +
        -a +
        ')" y="4" font-size="12" font-weight="bold" fill="' +
        (i >= 56 ? '#ff6259' : 'white') +
        '">' +
        i / 8 +
        '</text>';
    ticks += '</g>';
  }
  $('ticks').innerHTML =
    ticks +
    '<g fill="none" stroke-width="5" transform="rotate(141)"><circle r="109" pathLength="360" stroke="#d1e1ff44" stroke-dasharray="258 360"/><circle r="109" pathLength="360" stroke="var(--lime)" id="rev"/></g>';
  let prev = -1;
  return (car) => {
    const v = Math.round(Math.abs(car.state.speed) * 3.6);
    const { x, z } = car.pos;
    $('streets').setAttribute('transform', 'scale(.54) translate(' + -x + ' ' + -z + ')');
    $('map')
      .querySelector('svg>path')
      .setAttribute('transform', 'rotate(' + (-car.state.yaw * 180) / Math.PI + ')');
    if (prev === v) return;
    prev = v;
    $('tips').style.opacity = v > 6 ? 0 : 1;
    $('speed').textContent = String(v).padStart(3, '0');
    $('shift').textContent = v === 0 ? 'N' : car.state.speed < 0 ? 'R' : Math.min(7, 1 + Math.floor(v / 40));
    $('rev').setAttribute('stroke-dasharray', (v ? 72 + (v % 40) * 4.3 : 27) + ' 360');
  };
}
async function init() {
  const canvas = $('view');
  if (!canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }))
    throw Error('Enable WebGL 2 to drive.');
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
    gfx.configure(k);
    if (k === 'fov' && game?.g.mode === 'DRIVING') car.follow(0, false, s.fov);
  });
  loadMessage(24, 'Building Dead City Drive');
  await new Promise(requestAnimationFrame);
  const world = buildWorld(scene),
    car = makeCar(scene, camera, world.boxes, world.maps),
    drawHud = hud();
  loadMessage(65, 'Lighting the streets');
  await new Promise(requestAnimationFrame);
  const gfx = pipeline(canvas, scene, camera, world, car, s),
    keys = new Set();
  let game, menu;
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
    if (!game || game.g.mode === 'DRIVING') car.follow(0, false, s.fov);
    menu?.frame();
    gfx.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.5) * s.scale * factor);
  }
  resize();
  window.addEventListener('resize', resize);
  function step(dt) {
    if (!panel.hidden || menu.screen) return;
    while (dt > 1e-8) {
      const d = Math.min(dt, 1 / 120);
      game.update(d);
      menu.check();
      if (menu.screen) break;
      elapsed += d;
      dt -= d;
    }
  }
  function draw() {
    if (['titleMenu', 'updates', 'controls'].includes(menu.screen)) return;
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
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.code;
    if (game && panel.hidden && (menu.screen || k === 'KeyM')) {
      if (!e.repeat && menu.key(k)) e.preventDefault();
      return;
    }
    if (game && driving.includes(k) && panel.hidden) {
      e.preventDefault();
      keys.add(k);
    }
    if (e.repeat || !game) return;
    if (k === 'KeyG' || (k === 'Escape' && !panel.hidden)) {
      keys.clear();
      game.release();
      toggle();
      return;
    }
    if (panel.hidden) {
      if (k === 'KeyX' || game.g.mode !== 'DRIVING') {
        game.command(k);
        if (k !== 'KeyF') return;
      }
    } else return;
    if (k === 'KeyR') {
      keys.clear();
      car.reset();
      game.startStreet();
      car.follow(0, true, s.fov);
    }
    if (k === 'KeyC') {
      car.state.near = !car.state.near;
      car.follow(0, true, s.fov);
    }
    if (k === 'KeyF')
      (document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(() => {});
  });
  $('gear').addEventListener('click', () => {
    game?.release();
    keys.clear();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    keys.clear();
    loadMessage(0, 'Graphics context lost · waiting for GPU');
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  const info = gfx.renderer.info;
  function profile(dt) {
    frames++;
    total += dt;
    if (total < 0.8) return;
    const fps = frames / total;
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
  function animate(now) {
    if (lost) return;
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    step(Math.min(dt, 0.1));
    draw();
    profile(dt);
    requestAnimationFrame(animate);
  }
  // Let a local model appear on the first frame. A slow transfer can finish mid-drive.
  const vehicle = car.load(gfx.renderer, (text) => {
    $('asset').textContent = text;
    if (!$('loading').hidden && !lost) loadMessage(85, text);
  });
  await Promise.race([vehicle, new Promise((resolve) => setTimeout(resolve, 1800))]);
  if (lost) return;
  game = await survival(scene, camera, car, world, s, keys, panel, canvas);
  menu = menus(camera, world, car, game, keys, s);
  window.render_game_to_text = () =>
    JSON.stringify({
      mode: panel.hidden ? menu.screen || game.g.mode : 'settings',
      garage,
      motel,
      axes: 'metres +x east, +z south. yaw 0 north, positive left',
      x: car.pos.x,
      z: car.pos.z,
      ...car.state,
      survival: game.text(),
      kmh: +$('speed').textContent,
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
  step(0.001);
  draw();
  $('loading').hidden = true;
  last = performance.now();
  requestAnimationFrame(animate);
}
init().catch((e) => {
  loadMessage(0, e.message);
  console.error(e);
});
