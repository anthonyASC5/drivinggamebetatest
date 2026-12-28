import * as T from 'three';
import { accepts, blank, finishes, fittings, gauges } from '../weapons/Catalog.js';
import { mounts, worldGun } from '../weapons/Arsenal.js';

// The garage's layout, turned on a gun: it floats over the bench, dots mark
// what can be swapped, and the choices run along the bottom.
const { clamp, damp } = T.MathUtils;
const art = {
  optic: '<path d="M4 20H40M10 20V25H34V20M8 8H36V20H8ZM14 14H30"/><circle cx="22" cy="14" r="3"/>',
  muzzle: '<path d="M3 13H18V21H3ZM18 9H38V25H18ZM23 9V25M28 9V25M33 9V25"/>',
  magazine: '<path d="M14 3H30L33 29H18ZM16 9H31M17 15H32M17 21H32"/>',
  grip: '<path d="M4 8H40M16 8 17 29H27L28 8M17 15H27M17 21H27"/>',
  stock: '<path d="M4 10H22L40 6V28L30 26 22 17H4Z"/>',
  gun: '<path d="M3 11H41V16H26L24 20H18L15 29H8L11 16H3ZM30 16 33 25"/>',
  none: '<path d="M10 17H34"/>',
};
const picture = (k) => `<svg viewBox="0 0 44 34">${art[k] ?? art.none}</svg>`;
export function workbenchUI(camera, game, s, leave) {
  const root = document.getElementById('bench');
  const $ = (name) => root.querySelector('.' + name);
  const { shop } = game;
  let gun = null, name = '', tab = 'Parts', zone = null, angle = -0.5, lift = 0.16, zoom = 1, toAngle = angle, toLift = lift, toZoom = 1, clock = 0;
  const centre = new T.Vector3(), focus = new T.Vector3(), toFocus = new T.Vector3(), v = new T.Vector3(), nodes = {};
  const tune = () => ({ damage: s.damage, rpm: s.rpm });
  const guns = () => [...game.owned].filter((n) => accepts[n]);
  const key = 'harbor.guns.v1';
  // Builds are remembered between sessions; what you have paid for is not.
  const paid = new Set();
  function rebuild() {
    gun?.removeFromParent();
    gun = worldGun(name === 'Akimbo' ? 'Desert Eagle' : name, game.buildOf(name));
    gun.position.copy(shop.display);
    gun.rotation.y = Math.PI / 2;
    shop.root.parent.add(gun);
    gun.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(gun);
    box.getCenter(centre);
    gun.userData.size = Math.max(box.max.x - box.min.x, 0.36);
  }
  function choose(next) {
    name = next;
    zone = null;
    toFocus.set(0, 0, 0);
    toZoom = 1;
    rebuild();
    draw();
  }
  const card = (title, note, icon, on, act, cls = '') => {
    const b = document.createElement('button');
    b.className = cls;
    b.innerHTML = `${icon}<span>${title}${note ? `<small>${note}</small>` : ''}</span>`;
    if (on !== null) b.setAttribute('aria-pressed', on);
    b.onclick = act;
    $('strip').append(b);
    return b;
  };
  function rows(cls, list, current, act) {
    $(cls).replaceChildren(
      ...list.map((n) => {
        const b = document.createElement('button');
        b.textContent = n;
        b.setAttribute('aria-pressed', n === current);
        b.onclick = () => act(n);
        return b;
      }),
    );
  }
  function meters(build) {
    const list = gauges(name, build, tune());
    $('meters').innerHTML = list.map(([label, x]) => `<div>${label}<i style="--v:${clamp(x, 0.02, 1)}"></i></div>`).join('');
  }
  function pick(k) {
    zone = k;
    const at = k && mounts(name === 'Akimbo' ? 'Desert Eagle' : name)[k];
    if (at) {
      gun.localToWorld(toFocus.copy(at)).sub(centre).multiplyScalar(0.8);
      toZoom = 1.75;
    } else {
      toFocus.set(0, 0, 0);
      toZoom = 1;
    }
    draw();
  }
  function fit(k, i, price) {
    const build = game.buildOf(name), id = name + k + i;
    if (build[k] !== i && price && !paid.has(id)) {
      if (game.g.coins < price) {
        $('status').textContent = 'Need ' + (price - game.g.coins).toLocaleString() + ' more coins';
        return;
      }
      game.g.coins -= price;
      paid.add(id);
    }
    paid.add(name + k + build[k]);
    build[k] = i;
    done();
  }
  function done() {
    game.refit();
    game.sound.cue('wrench');
    rebuild();
    draw(true);
    try {
      localStorage.setItem(key, JSON.stringify(Object.fromEntries([...game.builds].map(([n, b]) => [n, b.finish]))));
    } catch {}
  }
  function draw(keep) {
    const build = game.buildOf(name), strip = $('strip'), at = keep ? strip.scrollLeft : 0, parts = accepts[name];
    $('benchName').textContent = name;
    $('coins').textContent = game.g.coins.toLocaleString() + ' coins';
    $('status').textContent = 'Parts last for this run';
    rows('guns', guns(), name, choose);
    rows('tabs', ['Parts', 'Finish'], tab, (t) => ((tab = t), pick(null)));
    for (const [k, b] of Object.entries(nodes)) b.setAttribute('aria-pressed', k === zone);
    strip.replaceChildren();
    if (tab === 'Finish')
      for (const [title, color] of finishes) card(title, color ? 'Bench coat' : 'As issued', `<i class="chip" style="background:${color ?? 'linear-gradient(135deg,#8a8f96,#2a2d31)'}"></i>`, build.finish === color, () => ((build.finish = color), done()));
    else if (zone) {
      const [title, ...options] = fittings[zone];
      card('Back', '', '<i></i>', null, () => pick(null), 'back');
      options.forEach(([label, note, price], i) => {
        const have = build[zone] === i, bought = !price || paid.has(name + zone + i);
        const b = card(label, have ? 'Fitted' : bought ? note : price.toLocaleString() + ' coins', picture(i ? zone : 'none'), have, () => fit(zone, i, price));
        b.title = title + ' · ' + note;
        b.onpointerenter = b.onfocus = () => meters({ ...build, [zone]: i });
        b.onpointerleave = b.onblur = () => meters(build);
      });
    } else for (const k of parts) card(fittings[k][0], fittings[k][build[k] + 1][0], picture(k), null, () => pick(k));
    meters(build);
    strip.scrollLeft = at;
  }
  for (const k of Object.keys(fittings)) {
    const b = document.createElement('button');
    b.innerHTML = `<span>${fittings[k][0]}</span>`;
    b.setAttribute('aria-label', fittings[k][0]);
    b.onclick = () => ((tab = 'Parts'), pick(k));
    $('nodes').append(b);
    nodes[k] = b;
  }
  const pad = $('orbit');
  pad.onpointerdown = (e) => pad.setPointerCapture(e.pointerId);
  pad.onpointermove = (e) => {
    if (!pad.hasPointerCapture(e.pointerId)) return;
    toAngle += e.movementX * 0.009;
    toLift = clamp(toLift + e.movementY * 0.006, -0.5, 1.2);
  };
  pad.onwheel = (e) => {
    e.preventDefault();
    toZoom = clamp(toZoom * Math.exp(-e.deltaY * 0.001), 0.7, 3);
  };
  function exit() {
    gun?.removeFromParent();
    gun = null;
    leave();
  }
  $('leave').onclick = exit;
  function frame() {
    if (!gun) return;
    // Turn the gun rather than the room, so the bench always lies behind it.
    gun.rotation.set(0, Math.PI / 2 + angle, 0);
    gun.rotateZ(-lift * 0.9);
    const size = gun.userData.size, reach = Math.max(0.5, size * 1.3);
    camera.up.set(0, 1, 0);
    camera.position.copy(centre).add(v.set(reach + 0.1, 0.16, 0));
    camera.lookAt(v.copy(centre).add(focus));
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.max(0.32, (size * 0.74) / camera.aspect / reach) / zoom)) * 1.12;
    camera.rotateX(-T.MathUtils.degToRad(camera.fov) * 0.15);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    gun.updateMatrixWorld(true);
    const points = mounts(name === 'Akimbo' ? 'Desert Eagle' : name);
    for (const [k, b] of Object.entries(nodes)) {
      const show = tab === 'Parts' && accepts[name].includes(k) && points[k];
      b.hidden = !show;
      if (!show) continue;
      gun.localToWorld(v.copy(points[k])).project(camera);
      b.style.transform = `translate(${((v.x + 1) * innerWidth) / 2}px,${((1 - v.y) * innerHeight) / 2}px)`;
    }
  }
  return {
    get ready() {
      return guns().length > 0;
    },
    open() {
      const list = guns();
      angle = toAngle = -0.45;
      lift = toLift = 0.12;
      zoom = 0.7;
      clock = 0;
      tab = 'Parts';
      choose(list.includes(game.g.weapon) ? game.g.weapon : list[0]);
    },
    forget: () => paid.clear(),
    frame,
    update(dt) {
      clock += dt;
      shop.update(dt, camera.position, false);
      if (gun) gun.position.y = shop.display.y + Math.sin(clock * 1.3) * 0.004;
      angle = damp(angle, toAngle, 7, dt);
      lift = damp(lift, toLift, 7, dt);
      zoom = damp(zoom, toZoom, 6, dt);
      focus.lerp(toFocus, 1 - Math.exp(-6 * dt));
      frame();
    },
    key(k) {
      if (k === 'Escape') {
        zone ? pick(null) : exit();
        return true;
      }
      if (k === 'ArrowLeft' || k === 'ArrowRight') {
        const cards = [...$('strip').querySelectorAll('button')], i = cards.indexOf(document.activeElement);
        cards[clamp(i + (k === 'ArrowRight' ? 1 : -1), 0, cards.length - 1)]?.focus();
        return true;
      }
      return !['Enter', 'NumpadEnter', 'Space', 'Tab'].includes(k);
    },
    // Paint choices from earlier sessions.
    recall() {
      try {
        for (const [n, finish] of Object.entries(JSON.parse(localStorage.getItem(key)) ?? {})) if (accepts[n] && finishes.some((f) => f[1] === finish)) game.builds.set(n, { ...blank(), finish });
      } catch {}
    },
  };
}
