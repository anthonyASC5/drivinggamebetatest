import { garageUI } from './Garage.js';
import { garage, roads } from '../world.js';

export function menus(camera, world, car, game, keys, s) {
  const $ = (id) => document.getElementById(id);
  let screen = 'titleMenu',
    inside = false;
  const customs = garageUI(camera, car);
  const sign =
    '<g transform="translate(-25 88)"><circle r="13" fill="#ffa06c"/><text text-anchor="middle" fill="#22110a" font-size="17" font-weight="bold" y="6">M</text></g><g transform="translate(' +
    garage.x +
    ' ' +
    garage.z +
    ')"><circle r="13" fill="#c4ff39"/><text text-anchor="middle" fill="#111923" font-size="17" font-weight="bold" y="6">G</text></g>';
  $('streets').insertAdjacentHTML('beforeend', sign);
  $('routes').innerHTML = roads
    .map((r) => `<path d="M${r} -299V299M-299 ${r}H299" stroke="#505e72" stroke-width="21"/>`)
    .join('');
  $('blocks').innerHTML = world.boxes
    .filter((b) => !b.curb && !b.prop && !b.roof && !b.stairs)
    .map(
      (b) => `<rect x="${b.x0}" y="${b.z0}" width="${b.x1 - b.x0}" height="${b.z1 - b.z0}" fill="#2c3b4f"/>`,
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
    $('markers').innerHTML =
      enemies
        .filter((e) => e[2] > 0)
        .map(([x, z]) => `<circle cx="${x}" cy="${z}" r="4" fill="#ff5752"/>`)
        .join('') +
      sign +
      '<text x="51" y="66" fill="#c4ff39">GARAGE</text><text x="-48" y="94" text-anchor="end" fill="#ffa06c">MOTEL</text>';
  }
  function frame() {
    if (screen === 'garage') customs.frame();
  }
  function set(next) {
    keys.clear();
    game.release();
    if (screen === 'garage') camera.clearViewOffset();
    if (screen) $(screen).hidden = true;
    screen = next;
    if (screen) {
      document.body.dataset.screen = screen;
      $(screen).hidden = false;
      if (screen === 'atlas') map();
      else frame();
    } else {
      delete document.body.dataset.screen;
      if (game.g.mode === 'DRIVING') car.follow(0, true, s.fov);
    }
  }
  const buttons = [...$('titleMenu').querySelectorAll('button')];
  $('titleOptions').onclick = () => $('gear').click();
  $('titleControls').onclick = () => set('controls');
  $('titleUpdates').onclick = () => set('updates');
  $('controlsBack').onclick = () => set('titleMenu');
  $('newGame').onclick = $('continue').onclick = $('closeMap').onclick = $('leave').onclick = () => set(null);
  frame();
  return {
    get screen() {
      return screen;
    },
    frame,
    key(k) {
      if (screen) {
        const confirm = k === 'Enter' || k === 'NumpadEnter';
        const dismiss = k === 'Escape';
        if (screen === 'titleMenu') {
          const index = buttons.indexOf(document.activeElement);
          if (confirm) buttons[Math.max(0, index)].click();
          if (k === 'ArrowDown' || k === 'ArrowUp')
            buttons[
              ((index < 0 ? 0 : index) + (k === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length
            ].focus();
          return true;
        }
        if ((screen === 'updates' && dismiss) || (screen === 'controls' && (confirm || dismiss))) {
          set('titleMenu');
          return true;
        }
        if (
          screen === 'updates' ? confirm : screen === 'garage' ? confirm || dismiss : dismiss || k === 'KeyM'
        )
          set(null);
        return true;
      }
      if (k === 'KeyM') {
        set('atlas');
        return true;
      }
      return false;
    },
    check() {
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
      car.pos.set(garage.x, 0.14, garage.z);
      Object.assign(car.state, {
        speed: 0,
        yaw: -Math.PI / 2,
        steer: 0,
        gas: false,
        flare: 0,
      });
      car.root.rotation.y = car.state.yaw;
      car.update(0, new Set());
      customs.open();
      set('garage');
    },
  };
}
