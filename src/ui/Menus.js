import { garageUI } from './Garage.js';
import { workbenchUI } from './Workbench.js';
import { inventoryUI } from './Inventory.js';
import { storeUI } from './Store.js';
import { garage, lot, roads } from '../world.js';
import { label, mini, spread } from './MapSpots.js';

export function menus(camera, world, car, game, keys, s, openSettings, renderer, modes) {
  const $ = (id) => document.getElementById(id);
  let screen = 'titleMenu',
    inside = false,
    pausedAt = 0,
    backTo = 'titleMenu';
  const customs = garageUI(camera, car, game, world, () => set(null));
  const bench = workbenchUI(camera, game, s, () => resume());
  const bag = inventoryUI(game, s, renderer, () => resume());
  const store = storeUI(camera, game, s, bag.picture, () => resume());
  game.g.openStore = () => {
    set('store');
    store.open();
  };
  bench.recall();
  game.g.openBench = () => {
    if (!bench.ready) return game.tell('Nothing here to work on');
    set('bench');
    bench.open();
  };
  const at = (place) => game.secrets.doors.find((d) => d.place === place).at;
  // Places are plain rings with one letter; names appear on the large map.
  const places = [
    ['M', 'Motel', -25, 88],
    ['G', 'Garage', garage.x, garage.z],
    ['W', 'Gun shop', game.gunshop.x, game.gunshop.z],
    ['H', 'Hotel', world.hotel.x, world.hotel.z],
    ['P', 'Hollow Park', world.park.x, world.park.z],
    ['E', 'Harbor Exchange', world.exchange.door.x, world.exchange.door.z],
    ['C', 'Car lot', lot.x, lot.z],
    ['S', 'Supermarket', at('market').x, at('market').z],
    ['A', 'Ambulance', game.aid.at.x, game.aid.at.z],
    ['R', 'RUULA Records', at('studio').x, at('studio').z],
    ['6', 'Apartment 665', at('apartment').x, at('apartment').z],
    ['U', 'Explore the underground', at('depths').x, at('depths').z],
  ];
  const disc = (letter, r) => `<circle r="${r}" fill="#07090c" stroke="#fff"/><text text-anchor="middle" fill="#fff" font-size="${r * 1.18}" font-weight="300" y="${r * 0.42}">${letter}</text>`;
  const gem = (r) => `<path d="M0 ${-r}L${r} 0L0 ${r}L${-r} 0Z" fill="#07090c" stroke="#fff" stroke-width="1.6"/>`;
  const alert = (r) => `<path d="M0 ${-r}L${r} 0L0 ${r}L${-r} 0Z" fill="#fff"/><path d="M0 ${-r * 0.45}V${r * 0.12}M0 ${r * 0.4}V${r * 0.42}" stroke="#07090c" stroke-width="${r * 0.2}" stroke-linecap="round"/>`;
  // Everything worth marking just now. A mission shares the mark of the
  // building it starts at instead of sitting on top of it.
  function marks() {
    const list = places.map(([letter, name, x, z]) => ({ letter, name, x, z }));
    for (const m of game.jobs.active ? [] : game.jobs.available) {
      const { x, z } = m.location, host = list.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
      if (Math.hypot(host.x - x, host.z - z) < 25) host.job = m.title;
      else list.push({ name: m.title, job: '', x, z });
    }
    if (!game.huracan.used) list.push({ name: 'Gold Huracán', gem: true, x: target.x, z: target.z });
    return list;
  }
  const picture = (o, r) => (o.job !== undefined ? alert(r * 1.2) : o.gem ? gem(r) : disc(o.letter, r));
  const destinations = [
    { name: 'Gun shop', x: game.gunshop.x, z: game.gunshop.z },
    { name: 'Garage', x: garage.front, z: garage.z }, { name: 'Motel', x: -14, z: 88 },
    { name: 'Hotel', ...world.hotel }, { name: 'Car lot', x: lot.x + 20, z: lot.z },
    { name: 'Supermarket', x: at('market').x, z: at('market').z }, { name: 'Ambulance', ...game.aid.at },
    { name: 'Explore the underground', x: at('depths').x, z: at('depths').z },
    { name: 'RUULA Records', x: at('studio').x, z: at('studio').z }, { name: 'Apartment 665', x: at('apartment').x, z: at('apartment').z },
    { name: 'Gold Huracán', x: game.huracan.root.position.x, z: game.huracan.root.position.z },
    { name: 'Hollow Park', x: world.park.x, z: world.park.z + world.park.half + 4 },
    { name: 'Harbor Exchange', x: world.exchange.door.x, z: world.exchange.door.z + 2 },
    { name: 'Mystery box', ...game.mystery },
  ];
  const route = $('routeSelect');
  route.add(new Option('Off', ''));
  for (const spot of destinations) route.add(new Option(spot.name, spot.name));
  route.onchange = () => game.g.destination = destinations.find(spot => spot.name === route.value);
  const huracanOption = [...route.options].find(option => option.value === 'Gold Huracán');
  route.value = destinations[0].name;
  route.onchange();
  const target = game.huracan.root.position;
  const huracan = destinations.find(spot => spot.name === 'Gold Huracán');
  const small = mini($('spots'));
  let marked = '';
  $('streets').insertAdjacentHTML('beforeend', '<path id="gps" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round" stroke-opacity=".85"/>');
  $('routes').innerHTML = roads
    .map((r) => `<path d="M${r} -299V299M-299 ${r}H299" stroke="#fff" stroke-opacity=".13" stroke-width="17"/>`)
    .join('');
  $('blocks').innerHTML = world.boxes
    .filter((b) => !b.curb && !b.prop && !b.roof && !b.stairs)
    .map(
      (b) => `<rect x="${b.x0}" y="${b.z0}" width="${b.x1 - b.x0}" height="${b.z1 - b.z0}" fill="#fff" fill-opacity=".07"/>`,
    )
    .join('');
  function map() {
    const driving = game.g.mode === 'DRIVING',
      { p, yaw, enemies } = game.text();
    const pos = driving ? car.pos : p;
    $('here').setAttribute(
      'transform',
      `translate(${pos.x} ${pos.z}) rotate(${(-(driving ? car.state.yaw : yaw) * 180) / Math.PI})`,
    );
    $('parked').style.display = driving ? 'none' : '';
    $('parked').setAttribute('cx', car.pos.x);
    $('parked').setAttribute('cy', car.pos.z);
    const spots = marks().map((o) => ({ ...o, y: o.z, r: 11, lines: o.job ? [o.name, o.job] : [o.name] })), goal = game.jobs.target ?? game.g.beacon;
    if (goal) spots.push({ goal: true, x: goal.x, y: goal.z, r: 9, lines: [goal.name], hot: goal === game.g.beacon });
    // Icons part just enough not to touch, then the names find room around them.
    spread(spots.map((o) => [o.x, o.y]), 24).forEach(([x, y], i) => Object.assign(spots[i], { x, y }));
    const names = label(spots, { x0: -300, x1: 300, y0: -300, y1: 300 }, { avoid: [{ x: pos.x, y: pos.z, r: 14 }, ...(driving ? [] : [{ x: car.pos.x, y: car.pos.z, r: 7 }])] });
    $('markers').innerHTML =
      enemies
        .filter((e) => e[2] > 0)
        .map(([x, z]) => `<circle cx="${x}" cy="${z}" r="2.4" fill="#ff5a50" fill-opacity=".7"/>`)
        .join('') +
      names.map(({ line }) => (line ? `<path d="M${line.slice(0, 2).join(' ')}L${line.slice(2).join(' ')}" stroke="#fff" stroke-opacity=".45"/>` : '')).join('') +
      spots.map((o) => `<g transform="translate(${o.x} ${o.y})">${o.goal ? `<circle r="9" fill="${o.hot ? '#ff5a50' : '#fff'}"/>` : picture(o, 11)}</g>`).join('') +
      names.map((n, i) => spots[i].lines.map((s, k) => `<text${k || spots[i].goal ? ' class="job"' : ''} x="${n.x}" y="${n.y + k * 16}" text-anchor="${n.anchor}">${s}</text>`).join('')).join('');
    const n = game.secrets.found.size;
    $('hour').textContent = s.day === 'Cycle' ? game.clock.label : s.day;
    $('tally').textContent = `Side missions ${Object.values(game.jobs.status).filter((v) => v === 'done').length} of ${Object.keys(game.jobs.missions).length} · Secrets ${n} of ${Object.keys(game.secrets.names).length}`;
  }
  function frame() {
    if (screen === 'garage') customs.frame();
    if (screen === 'bench') bench.frame();
    if (screen === 'store') store.frame();
  }
  function set(next) {
    keys.clear();
    game.release();
    // A second mode keeps the city out of its way entirely.
    const road = modes.road;
    if (screen) $(screen).hidden = true;
    screen = next;
    if (screen) {
      document.body.dataset.screen = screen;
      $(screen).hidden = false;
      if (screen === 'atlas') map();
      else frame();
    } else {
      delete document.body.dataset.screen;
      if (road ? road.g.mode === 'DRIVING' : game.g.mode === 'DRIVING') car.follow(0, true, s.fov);
    }
  }
  const list = (id) => [...$(id).querySelectorAll('nav button')].filter((b) => !b.hidden);
  const grab = () => !modes.road && game.g.mode !== 'DRIVING' && game.captureMouse();
  function pause() {
    if (screen) return;
    pausedAt = performance.now();
    const road = !!modes.road;
    for (const id of ['pauseReset', 'pauseNew']) $(id).hidden = road;
    for (const id of ['pauseRestart', 'pauseGarage', 'pauseRadio']) $(id).hidden = !road;
    if (road) $('pauseRadio').textContent = modes.road.radio ? 'Radio off' : 'Radio on';
    set('pause');
  }
  game.g.pause = pause;
  function resume() {
    set(null);
    grab();
  }
  let started = false;
  function start() {
    started = true;
    set(null);
    game.captureMouse();
  }
  // The city keeps its place while you are elsewhere, so it can be picked up again.
  function cityMenu() {
    $('cityContinue').hidden = !started;
    set('cityMenu');
    (started ? $('cityContinue') : $('newGame')).focus({ focusVisible: false });
  }
  // Destructive choices ask once, in place, and forget the question on blur.
  for (const [id, act] of [
    ['pauseReset', () => (game.respawn(), resume())],
    ['pauseNew', () => (bench.forget(), game.restart(true, false), bench.recall(), start())],
  ]) {
    const b = $(id),
      label = b.textContent;
    const calm = () => {
      b.textContent = label;
      delete b.dataset.armed;
    };
    b.onclick = () => {
      if (b.dataset.armed) {
        calm();
        act();
      } else {
        b.dataset.armed = 1;
        b.textContent = b.dataset.confirm;
      }
    };
    b.onblur = b.onpointerleave = calm;
  }
  const read = (page) => () => {
    backTo = screen;
    set(page);
  };
  $('titleOptions').onclick = $('pauseOptions').onclick = openSettings;
  $('titleControls').onclick = $('pauseControls').onclick = read('controls');
  $('titleUpdates').onclick = read('updates');
  $('controlsBack').onclick = () => set(backTo);
  const anew = () => {
    if (started) {
      bench.forget();
      game.restart(true, false);
      bench.recall();
    }
    start();
  };
  $('newGame').onclick = $('continue').onclick = anew;
  $('cityContinue').onclick = resume;
  $('modeCity').onclick = cityMenu;
  $('cityBack').onclick = () => set('titleMenu');
  $('modeRoad').onclick = () => modes.enter();
  $('pauseTitle').onclick = $('resTitleBack').onclick = async () => {
    if (modes.road) await modes.exit();
    set('titleMenu');
  };
  const again = () => {
    set(null);
    modes.road.begin();
  };
  $('pauseRestart').onclick = $('resAgain').onclick = again;
  $('pauseGarage').onclick = $('resGarage').onclick = () => modes.road.garage();
  $('pauseRadio').onclick = () => {
    modes.road.command('KeyB');
    resume();
  };
  // Money, a gun, the keys and no opening: for trying things out.
  $('testMode').onclick = () => {
    game.restart(true, true);
    start();
    game.tell('Test mode · The Audi is out front');
  };
  $('resume').onclick = resume;
  $('closeMap').onclick = resume;
  frame();
  return {
    get screen() {
      return screen;
    },
    frame,
    pause,
    show: set,
    settings: openSettings,
    garage(host) {
      if (!host) return customs.forget();
      customs.open(host);
      set('garage');
    },
    update(dt) {
      if (screen === 'garage') customs.update(dt);
      if (screen === 'bench') bench.update(dt);
      if (screen === 'store') store.update(dt);
    },
    key(k) {
      if (screen === 'garage') return customs.key(k);
      if (screen === 'bench') return bench.key(k);
      if (screen === 'store') return store.key(k);
      if (screen === 'bag') {
        if (k === 'KeyI' || k === 'Escape') resume();
        return k !== 'Tab' && k !== 'Enter' && k !== 'Space';
      }
      if (screen === 'atlas' && document.activeElement === route && !['Escape', 'KeyM'].includes(k)) return false;
      if (screen) {
        const confirm = k === 'Enter' || k === 'NumpadEnter',
          dismiss = k === 'Escape';
        if (['titleMenu', 'cityMenu', 'pause', 'results'].includes(screen)) {
          if (dismiss && screen === 'cityMenu') return set('titleMenu'), true;
          if (screen === 'results' && k === 'KeyR') return again(), true;
          // Leaving pointer lock can report Esc twice; the second is not a resume.
          if (dismiss && screen === 'pause' && performance.now() - pausedAt > 250) resume();
          const buttons = list(screen),
            index = buttons.indexOf(document.activeElement);
          if (confirm) (buttons[index] ?? buttons.find((b) => !b.hidden)).click();
          const back = k === 'ArrowUp' || k === 'ArrowLeft';
          if (back || k === 'ArrowDown' || k === 'ArrowRight')
            buttons[(index < 0 ? 0 : index + (back ? -1 : 1) + buttons.length) % buttons.length].focus();
          return k !== 'Tab';
        }
        if (screen === 'controls' && (confirm || dismiss)) set(backTo);
        else if (screen === 'updates' && dismiss) set(backTo);
        else if (screen === 'updates' && confirm) anew();
        else if (screen === 'atlas' && (dismiss || k === 'KeyM')) resume();
        return k !== 'Tab';
      }
      if (k === 'Escape') {
        pause();
        return true;
      }
      if (modes.road) return k === 'KeyM' || k === 'KeyI';
      if (k === 'KeyI') {
        if (!game.onFoot()) return false;
        set('bag');
        bag.open();
        return true;
      }
      if (k === 'KeyM') {
        set('atlas');
        return true;
      }
      return false;
    },
    spots: small.draw,
    check() {
      const list = marks(), now = JSON.stringify(list);
      if (now !== marked) (marked = now), small.set(list, picture);
      if (game.huracan.used && route.value === 'Gold Huracán') {
        route.value = ''; route.onchange();
      }
      if (huracan.x !== target.x || huracan.z !== target.z) {
        huracan.x = target.x; huracan.z = target.z;
      }
      if (huracanOption.disabled !== !!game.huracan.used) huracanOption.disabled = !!game.huracan.used;
      const { x, z } = car.pos;
      if (x < garage.front - 1 || Math.abs(z - garage.z) > 12) inside = false;
      if (
        inside ||
        game.g.mode !== 'DRIVING' ||
        x < garage.front + 3 ||
        x > 43 ||
        Math.abs(z - garage.z) > garage.halfWidth
      )
        return;
      inside = true;
      game.clearBay();
      customs.open();
      set('garage');
    },
  };
}
