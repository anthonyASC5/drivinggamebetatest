import * as T from 'three';
import { accepts, blank, gauges, melee, weapons } from '../weapons/Catalog.js';
import { worldGun } from '../weapons/Arsenal.js';

// The dealer's counter, laid out like the workbench: the gun floats over the
// glass, you can turn it round, and the stock runs along the bottom.
const { clamp, damp } = T.MathUtils;
export const shelves = {
  Sidearms: ['MAC-10', 'Magnum', 'P90'],
  Rifles: ['AK-47', 'AKS-74U', 'M4', 'Carbine', 'Hunting Rifle', 'AS VAL'],
  Heavy: ['Grenade', 'Pump Shotgun', 'LMG'],
  Melee: ['Hunting Knife', 'Hockey Stick', 'Slugger', 'Bayonet', 'Axe'],
};
const notes = {
  'MAC-10': 'Empties itself in under two seconds', Magnum: 'Six rounds, each one final', P90: 'Fifty rounds, easy to hold', 'AK-47': 'Never lets you down', 'AKS-74U': 'An AK cut short for indoors',
  M4: 'Fast and level', Carbine: 'Hits hard at any distance', 'Hunting Rifle': 'Scoped, slow, exact', 'AS VAL': 'They never hear it', Grenade: 'Four to a box · Left click throws', 'Pump Shotgun': 'Clears a hallway', LMG: 'Eighty rounds before you stop',
  'Hunting Knife': 'Quick and quiet', 'Hockey Stick': 'The longest reach', Slugger: 'Sends them backwards', Bayonet: 'A longer blade', Axe: 'Slow, and usually enough',
};
export function storeUI(camera, game, s, picture, leave) {
  const root = document.getElementById('store'), $ = (name) => root.querySelector('.' + name);
  const { shop } = game, centre = new T.Vector3(450, 1.4, 449.05), v = new T.Vector3(), models = new Map();
  let gun = null, name = '', shelf = 'Rifles', angle = -0.4, lift = 0.1, zoom = 1, toAngle = angle, toLift = lift, toZoom = 1, clock = 0, wait = 0;
  function choose(next) {
    name = next;
    gun?.removeFromParent();
    if (!models.has(name)) {
      // Hung from its own middle, so it turns in place.
      const model = worldGun(name, blank()), hook = new T.Group(), box = new T.Box3().setFromObject(model), size = box.getSize(new T.Vector3());
      box.getCenter(v);
      model.position.sub(v);
      hook.add(model);
      hook.userData.size = Math.max(size.z, size.y * 1.6, 0.3);
      models.set(name, hook);
    }
    gun = models.get(name);
    gun.position.copy(centre);
    shop.root.parent.add(gun);
    draw();
  }
  const owned = () => game.owned.has(name) && !weapons[name].thrown;
  function draw(message) {
    const { price } = weapons[name], strip = $('strip'), at = strip.scrollLeft, have = owned();
    $('storeName').textContent = name;
    $('note').textContent = notes[name];
    $('coins').textContent = game.g.coins.toLocaleString() + ' coins';
    $('status').textContent = message ?? (accepts[name] ? 'Takes parts from the workbench' : '');
    $('meters').innerHTML = gauges(name, blank(), { damage: s.damage, rpm: s.rpm }).map(([label, x]) => `<div>${label}<i style="--v:${clamp(x, 0.02, 1)}"></i></div>`).join('');
    const b = $('buy');
    b.textContent = have ? (melee(name) ? 'Yours' : 'Take ammunition') : `Buy · ${price.toLocaleString()}`;
    b.disabled = (have && melee(name)) || (!have && game.g.coins < price);
    $('tabs').replaceChildren(...Object.keys(shelves).map((k) => {
      const t = document.createElement('button');
      t.textContent = k;
      t.setAttribute('aria-pressed', k === shelf);
      t.onclick = () => ((shelf = k), choose(shelves[k][0]));
      return t;
    }));
    strip.replaceChildren(...shelves[shelf].map((n) => {
      const c = document.createElement('button'), mine = game.owned.has(n) && !weapons[n].thrown;
      c.className = 'gun';
      c.innerHTML = `<img alt="" draggable="false" src="${picture(n)}"><span>${n}<small>${mine ? 'Owned' : weapons[n].price.toLocaleString() + ' coins'}</small></span>`;
      c.setAttribute('aria-pressed', n === name);
      c.onclick = () => choose(n);
      return c;
    }));
    strip.scrollLeft = at;
  }
  function buy() {
    if ($('buy').disabled || wait > 0) return;
    const refused = game.buy(name);
    wait = 0.5;
    draw(refused ?? (owned() || weapons[name].thrown ? name + ' · Yours' : ''));
  }
  $('buy').onclick = buy;
  const pad = $('orbit');
  pad.onpointerdown = (e) => pad.setPointerCapture(e.pointerId);
  pad.onpointermove = (e) => {
    if (!pad.hasPointerCapture(e.pointerId)) return;
    toAngle += e.movementX * 0.009;
    toLift = clamp(toLift + e.movementY * 0.006, -0.9, 0.9);
  };
  pad.onwheel = (e) => {
    e.preventDefault();
    toZoom = clamp(toZoom * Math.exp(-e.deltaY * 0.001), 0.7, 2.6);
  };
  function exit() {
    gun?.removeFromParent();
    gun = null;
    leave();
  }
  $('leave').onclick = exit;
  function frame() {
    if (!gun) return;
    game.sights.rig.visible = false;
    gun.position.y = centre.y + Math.sin(clock * 1.3) * 0.006;
    gun.rotation.set(lift, Math.PI / 2 + angle, 0, 'XYZ');
    const reach = 1.05, size = gun.userData.size;
    camera.up.set(0, 1, 0);
    camera.position.set(centre.x, centre.y + 0.12, centre.z + reach);
    camera.lookAt(centre);
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.max(0.36, (size * 0.95) / camera.aspect) / reach / zoom));
    // Lift the gun clear of the cards.
    camera.rotateX(-T.MathUtils.degToRad(camera.fov) * 0.13);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  return {
    open() {
      game.sights.cancel();
      angle = toAngle = -0.35;
      lift = toLift = 0.08;
      zoom = 0.75;
      toZoom = 1;
      clock = 0;
      shelf = 'Rifles';
      choose('AK-47');
    },
    frame,
    update(dt) {
      clock += dt;
      wait -= dt;
      game.districtMap.stepVehicles(0, camera.position);
      shop.update(dt, camera.position, true);
      if (Math.abs(toAngle - angle) < 0.01) toAngle += dt * 0.12;
      angle = damp(angle, toAngle, 7, dt);
      lift = damp(lift, toLift, 7, dt);
      zoom = damp(zoom, toZoom, 6, dt);
      frame();
    },
    key(k) {
      const list = shelves[shelf], i = list.indexOf(name), tabs = Object.keys(shelves);
      if (k === 'Escape') exit();
      else if (k === 'KeyX' || k === 'Enter' || k === 'NumpadEnter') buy();
      else if (k === 'ArrowRight' || k === 'KeyD') choose(list[(i + 1) % list.length]);
      else if (k === 'ArrowLeft' || k === 'KeyA') choose(list[(i + list.length - 1) % list.length]);
      else if (k === 'ArrowUp' || k === 'ArrowDown') choose(shelves[(shelf = tabs[(tabs.indexOf(shelf) + (k === 'ArrowUp' ? tabs.length - 1 : 1)) % tabs.length])][0]);
      else return k !== 'Tab';
      return true;
    },
  };
}
