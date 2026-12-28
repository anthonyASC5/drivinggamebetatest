import * as T from 'three';
import { assemble } from '../weapons/Arsenal.js';
import { blank, gauges, melee } from '../weapons/Catalog.js';

// Fifteen slots for weapons and a shelf for gear. Things are picked up with the
// pointer, dropped on another slot to swap, or on the floor to leave behind.
const SLOTS = 15;
export function inventoryUI(game, s, renderer, close) {
  const root = document.getElementById('bag'), $ = (q) => root.querySelector(q);
  const layout = Array(SLOTS).fill(null), pictures = new Map();
  let chosen = null, drag = null;
  // Portraits come off the real models, lit by a small painted environment.
  const stage = new T.Scene(), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10), W = 384, H = 192;
  eye.layers.enable(1);
  let matcap, target;
  function portrait(name) {
    const build = game.buildOf(name), key = name + JSON.stringify(build);
    if (pictures.has(key)) return pictures.get(key);
    if (!matcap) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const x = c.getContext('2d'), g = x.createRadialGradient(46, 30, 4, 64, 64, 80);
      ['#ffffff', '#c4ccd4', '#6b737c', '#24282d'].forEach((v, i) => g.addColorStop(i / 3, v));
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
      matcap = new T.CanvasTexture(c);
      matcap.colorSpace = T.SRGBColorSpace;
      target = new T.WebGLRenderTarget(W, H, { samples: 4, colorSpace: T.SRGBColorSpace });
    }
    const model = name === 'Fists' ? null : assemble(name === 'Akimbo' ? 'Desert Eagle' : name, build ?? blank(), (color) => new T.MeshMatcapMaterial({ color: color.multiplyScalar(0.8), matcap }));
    if (!model) return null;
    stage.add(model);
    if (melee(name)) model.rotation.x = 0;
    const box = new T.Box3().setFromObject(model), size = box.getSize(new T.Vector3()), mid = box.getCenter(new T.Vector3());
    const half = Math.max(size.z / 2, size.y) * 1.08;
    Object.assign(eye, { left: -half, right: half, top: half / 2, bottom: -half / 2 });
    eye.updateProjectionMatrix();
    eye.position.copy(mid).x -= 3;
    eye.lookAt(mid);
    const old = renderer.getRenderTarget(), clear = renderer.getClearAlpha(), tone = renderer.toneMapping, was = renderer.autoClear;
    renderer.setRenderTarget(target);
    renderer.setClearAlpha(0);
    renderer.toneMapping = T.NoToneMapping;
    renderer.autoClear = true;
    renderer.render(stage, eye);
    const data = new Uint8Array(W * H * 4);
    renderer.readRenderTargetPixels(target, 0, 0, W, H, data);
    renderer.setRenderTarget(old);
    renderer.setClearAlpha(clear);
    Object.assign(renderer, { toneMapping: tone, autoClear: was });
    stage.remove(model);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const image = new ImageData(W, H);
    for (let y = 0; y < H; y++) image.data.set(data.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    c.getContext('2d').putImageData(image, 0, 0);
    const url = c.toDataURL();
    pictures.set(key, url);
    return url;
  }
  const gearArt = {
    med: '<path d="M6 11H38V29H6ZM16 11V6H28V11M22 15V25M17 20H27"/>',
    armor: '<path d="M12 4 17 8H27L32 4 38 9 35 16V30H9V16L6 9ZM15 15H29M15 21H29"/>',
    keys: '<circle cx="13" cy="17" r="8"/><circle cx="11" cy="17" r="2"/><path d="M21 17H40V23M34 17V22"/>',
    coins: '<ellipse cx="22" cy="10" rx="13" ry="5"/><path d="M9 10V24C9 31 35 31 35 24V10M9 17C9 24 35 24 35 17"/>',
  };
  const gear = () => {
    const { g } = game;
    return [
      g.meds && { id: 'med', title: 'Medkit', note: '×' + g.meds, use: 'Use', drop: true, text: 'Restores 40 health. You can carry three.' },
      g.armor > 0 && { id: 'armor', title: 'Body armor', note: g.armor, drop: true, text: 'Takes damage before you do.' },
      g.carKeys && { id: 'keys', title: 'Audi keys', note: '', text: 'Alex’s car, parked outside the hotel.' },
      { id: 'coins', title: 'Coins', note: g.coins.toLocaleString(), text: 'Spent at the gun shop, the car lot and the garage.' },
    ].filter(Boolean);
  };
  function sync() {
    for (let i = 0; i < SLOTS; i++) if (layout[i] && !game.owned.has(layout[i])) layout[i] = null;
    for (const n of game.owned) if (!layout.includes(n)) layout[layout.indexOf(null)] = n;
  }
  const order = () => game.arrange(layout.filter(Boolean));
  function tile(id, kind, inner, slot) {
    const b = document.createElement('button');
    b.className = 'slot' + (id ? '' : ' empty') + (id === chosen ? ' on' : '') + (kind === 'weapon' && id === game.g.weapon ? ' held' : '');
    b.dataset.slot = slot ?? '';
    b.innerHTML = inner;
    if (!id) {
      b.tabIndex = -1;
      return b;
    }
    b.onpointerdown = (e) => {
      if (e.button) return;
      drag = { id, kind, slot, x: e.clientX, y: e.clientY, on: false, from: b };
      b.setPointerCapture(e.pointerId);
    };
    b.onpointermove = (e) => {
      if (!drag || drag.from !== b) return;
      if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
        drag.on = true;
        drag.ghost = b.cloneNode(true);
        drag.ghost.classList.add('ghost');
        const { width, height } = b.getBoundingClientRect();
        Object.assign(drag.ghost.style, { width: width + 'px', height: height + 'px' });
        root.append(drag.ghost);
        b.classList.add('lifted');
      }
      if (!drag.on) return;
      drag.ghost.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%)`;
      const over = under(e);
      for (const o of root.querySelectorAll('.over')) o.classList.remove('over');
      over?.classList.add('over');
    };
    b.onpointerup = (e) => {
      const d = drag;
      drag = null;
      if (!d) return;
      d.ghost?.remove();
      if (!d.on) {
        chosen = id;
        return draw();
      }
      const over = under(e);
      if (over?.id === 'floor') discard(id, kind);
      else if (over && kind === 'weapon' && over.dataset.slot !== '') {
        const to = +over.dataset.slot;
        [layout[d.slot], layout[to]] = [layout[to], layout[d.slot]];
        order();
        game.sound.cue('cloth');
      } else if (over?.id === 'hands' && kind === 'weapon') game.select(id);
      draw();
    };
    b.onpointercancel = () => {
      drag?.ghost?.remove();
      drag = null;
      draw();
    };
    b.ondblclick = () => use(id, kind);
    return b;
  }
  const under = (e) => document.elementsFromPoint(e.clientX, e.clientY).map((o) => o.closest('#floor,#hands,#weapons .slot')).find((o) => o && !o.classList.contains('ghost'));
  function discard(id, kind) {
    if (kind === 'weapon' ? game.discard(id) : game.discardGear(id)) chosen = null;
    sync();
    order();
    draw();
  }
  function use(id, kind) {
    if (kind === 'weapon') game.select(id);
    else if (id === 'med') game.heal();
    draw();
  }
  function draw() {
    sync();
    const { g } = game;
    $('#weapons').replaceChildren(
      ...layout.map((name, i) => {
        const src = name && portrait(name), rounds = name === g.weapon ? [g.mag, g.reserve] : game.ammo.get(name);
        return tile(name, 'weapon', name ? `<em>${i < 9 ? i + 1 : ''}</em>${src ? `<img alt="" draggable="false" src="${src}">` : '<svg viewBox="0 0 44 34"><path d="M10 16C10 10 14 8 17 10 19 6 24 6 26 9 29 7 34 9 34 14V22C34 28 28 30 22 30 14 30 10 24 10 16ZM17 10V17M26 9V16"/></svg>'}<span>${name}<small>${melee(name) ? '' : rounds ? rounds[0] + ' / ' + rounds[1] : ''}</small></span>` : `<em>${i < 9 ? i + 1 : ''}</em>`, i);
      }),
    );
    const things = gear();
    $('#gear').replaceChildren(...things.map((o) => tile(o.id, 'gear', `<svg viewBox="0 0 44 34">${gearArt[o.id]}</svg><span>${o.title}<small>${o.note}</small></span>`)));
    if (!chosen || !(game.owned.has(chosen) || things.some((o) => o.id === chosen))) chosen = g.weapon;
    const item = things.find((o) => o.id === chosen), hands = $('#hands');
    const src = !item && portrait(chosen);
    hands.innerHTML = `<h3>${item ? item.title : chosen}</h3>${src ? `<img alt="" draggable="false" src="${src}">` : ''}${item ? `<p>${item.text}</p>` : `<div class="meters">${gauges(chosen, game.buildOf(chosen), { damage: s.damage, rpm: s.rpm }).map(([k, x]) => `<div>${k}<i style="--v:${Math.max(0.02, Math.min(1, x))}"></i></div>`).join('')}</div>`}<nav></nav>`;
    const nav = hands.querySelector('nav'), button = (text, act) => nav.append(Object.assign(document.createElement('button'), { textContent: text, onclick: act }));
    if (item?.use) button(item.use, () => use(chosen, 'gear'));
    if (!item && chosen !== g.weapon) button('Equip', () => use(chosen, 'weapon'));
    if (item ? item.drop : chosen !== 'Fists') button('Drop', () => discard(chosen, item ? 'gear' : 'weapon'));
  }
  $('.shut').onclick = close;
  return {
    open() {
      chosen = game.g.weapon;
      draw();
    },
    draw,
    picture: portrait,
  };
}
