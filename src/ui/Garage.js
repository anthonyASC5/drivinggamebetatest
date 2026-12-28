import * as T from 'three';
import { choices, factory, kits, readBuild, stance } from '../Customs.js';
import { catalog } from '../systems/Fleet.js';
import { garage } from '../world.js';

// The bay is a full-screen view of the car. Anchor dots sit on the bodywork,
// and whatever they open is laid out as one strip of cards along the bottom.
const { clamp, damp, lerp, smoothstep } = T.MathUtils;
const ease = (x) => smoothstep(x, 0, 1);
const FLOOR = 0.14,
  // Walls and ceiling the orbiting camera has to respect.
  ROOM = new T.Box3(new T.Vector3(20.3, 0.42, -190.4), new T.Vector3(42.9, 5.6, -169.6));
// Thin line drawings, one per zone.
const art = {
  hood: '<path d="M6 26C10 12 16 6 22 6S34 12 38 26ZM17 12 15 24M27 12 29 24"/>',
  front: '<path d="M4 10H40L37 26H7ZM12 15H32V22H12Z"/>',
  rear: '<path d="M4 8H40V20L35 27H9L4 20ZM15 20H29"/>',
  fenders: '<path d="M4 27V18Q6 12 14 10L40 7V27M12 27A9 9 0 0 1 30 27"/>',
  skirts: '<path d="M3 14H41L38 22H6ZM6 22 3 26H41L38 22"/>',
  diffuser: '<path d="M4 10H40L36 26H8ZM14 10 13 26M22 10V26M30 10 31 26"/>',
  splitter: '<path d="M8 10H36L34 18H10ZM3 24H41L36 18H8Z"/>',
  mirrors: '<path d="M8 10Q20 4 34 9V21Q20 24 8 20ZM22 23V29"/>',
  headlights: '<path d="M4 20Q14 8 40 8L36 20Q20 25 4 20ZM14 17A5 5 0 0 0 24 15"/>',
  doors: '<path d="M8 29V17L18 5H36V29ZM8 17H36M28 21H33"/>',
  roof: '<path d="M4 21 14 9H30L40 21M10 21H36" /><path d="M14 9H30" stroke-width="3"/>',
  trunk: '<path d="M5 14 12 8H39V25H5ZM5 14H39M19 18H26"/>',
  taillights: '<path d="M4 11H40V21H4ZM16 11V21M28 11V21"/>',
  spoiler: '<path d="M3 9H41L38 15H6ZM13 15 11 27M31 15 33 27"/>',
  exhaust: '<circle cx="13" cy="17" r="9"/><circle cx="13" cy="17" r="6"/><circle cx="32" cy="17" r="9"/><circle cx="32" cy="17" r="6"/>',
  frontRim: '<circle cx="22" cy="17" r="15"/><circle cx="22" cy="17" r="3"/><path d="M22 14V2M25 16 36 12M24 20 31 29M20 20 13 29M19 16 8 12"/>',
  rearRim: '<circle cx="22" cy="17" r="15"/><circle cx="22" cy="17" r="3"/><path d="M22 14V2M22 20V32M25 17H37M19 17H7M24 15 33 6M20 19 11 28M24 19 33 28M20 15 11 6"/>',
  tires: '<circle cx="22" cy="17" r="15"/><circle cx="22" cy="17" r="9.5"/><path d="M14 6 16 9M30 6 28 9M8 17H12M32 17H36M14 28 16 25M30 28 28 25"/>',
  engine: '<path d="M8 12H14V8H28V12H33L36 16H40V26H34L31 29H12L8 25ZM4 14V24M4 19H8"/>',
  turbo: '<circle cx="20" cy="18" r="11"/><circle cx="20" cy="18" r="4"/><path d="M20 7H38V14H30M20 14Q26 14 24 20M16 20Q16 14 20 14"/>',
  brakes: '<circle cx="22" cy="17" r="14"/><circle cx="22" cy="17" r="5"/><path d="M31 6A14 14 0 0 1 36 19L31 18A9 9 0 0 0 28 10Z"/>',
  tyres: '<circle cx="22" cy="17" r="15"/><circle cx="22" cy="17" r="9.5"/><path d="M8 11 13 13M8 23 13 21M36 11 31 13M36 23 31 21M17 3 19 8M27 3 25 8M17 31 19 26M27 31 25 26"/>',
  none: '<path d="M10 7 34 27M34 7 10 27"/>',
};
const icon = (k) => `<svg viewBox="0 0 44 34" aria-hidden="true">${art[k]}</svg>`;
// Orbit angle (0 at the nose, quarter turn at the side) and lift for each zone.
const views = {
  hood: [0.5, 0.5, 1.2], front: [0.35, 0.16, 1.3], splitter: [0.42, 0.07, 1.45], headlights: [0.5, 0.17, 1.6],
  mirrors: [1.05, 0.26, 1.6], fenders: [0.98, 0.17, 1.35], skirts: [1.45, 0.1, 1.2], frontRim: [1.15, 0.08, 1.8],
  rearRim: [1.95, 0.08, 1.8], tires: [1.3, 0.09, 1.7], rear: [2.75, 0.18, 1.3], diffuser: [2.85, 0.06, 1.5],
  doors: [1.4, 0.2, 1.3], roof: [1.9, 0.55, 1.2], trunk: [2.55, 0.4, 1.35],
  taillights: [2.65, 0.2, 1.5], spoiler: [2.55, 0.36, 1.3], exhaust: [2.8, 0.07, 1.8],
};
const performance_ = {
  engine: ['Engine', 'Top speed', [0, 500, 1100, 2000]],
  turbo: ['Turbo', 'Acceleration', [0, 400, 900, 1700]],
  brakes: ['Brakes', 'Stopping', [0, 250, 550, 1000]],
  tyres: ['Tyres', 'Grip', [0, 300, 700, 1300]],
};
const grades = ['Stock', 'Street', 'Sport', 'Race'];
const colors = [['Amber', '#ffb300'], ['Rosso', '#b3161b'], ['Burnt orange', '#d4581a'], ['Ocean', '#1269b8'], ['Midnight', '#14203f'], ['Violet', '#5b2c91'], ['Pearl', '#eaf1f6'], ['Silver', '#8d969e'], ['Graphite', '#3a3f45'], ['Black', '#0d0f12']];
const alloys = [['Silver', '#d7d9e0'], ['Gold', '#d4a769'], ['Bronze', '#6e4b2e'], ['Gunmetal', '#42474e'], ['Black', '#101214'], ['White', '#f2f3f4']];
const lights = [['Off', '#000000'], ['Ice', '#9fd0ff'], ['Blue', '#2f7dff'], ['Violet', '#8a3cff'], ['Magenta', '#ff2f9a'], ['Red', '#ff2418'], ['Orange', '#ff7a1c'], ['White', '#fff1dc']];
const hides = [['Black', '#232326'], ['Red', '#7c1a1c'], ['Tan', '#9a6238'], ['Cream', '#c9bda6'], ['Navy', '#1d2a4a'], ['Orange', '#b8531c'], ['Grey', '#6a6d72']];
const brakes = [['Orange', '#ff8700'], ['Red', '#c8161d'], ['Yellow', '#f5c400'], ['Blue', '#1c5fd0'], ['Silver', '#b9bdc3'], ['Black', '#15171a']];

// A body kit leaves these alone.
const kept = ['color', 'ambient', 'upholstery'];

export function garageUI(camera, car, game, world, leave) {
  const $ = (id) => document.getElementById(id);
  // The city's bay by default. Unlimited Drive brings its own: another shutter,
  // another purse, extra sections and somewhere else to drive out to.
  const city = { g: game.g, sound: game.sound, shutter: world.shutter, leave, sections: [], leaveLabel: 'Drive out', currency: 'coins', kept: 'Lasts for this run', first: 'Style' };
  let host = city;
  const shutter = { set: (v) => host.shutter.set(v) };
  const cue = (name) => host.sound.cue(name);
  // Each car keeps its own build. The Huracán retains the original save key.
  const storage = (name) => 'harbor.customs.v1' + (name === 'Lamborghini' ? '' : ':' + name);
  let angle = 0.82, lift = 0.24, zoom = 1,
    toAngle = angle, toLift = lift, toZoom = 1,
    phase = '', clock = 0, travelled = 0, idle = 0,
    section = 'Style', tab = 'Body', zone = null,
    anchors = {};
  const eye = new T.Vector3(), look = new T.Vector3(), v = new T.Vector3(), n = new T.Vector3(),
    from = new T.Vector3(), fromTurn = new T.Quaternion(), turn = new T.Quaternion(), ahead = new T.Vector3();
  const focus = new T.Vector3(),
    toFocus = new T.Vector3();
  // Where the head is turned while looking round the interior.
  const gaze = new T.Vector2();
  const seated = () => !phase && section === 'Style' && tab === 'Interior' && !!car.cockpit;
  const from0 = { at: new T.Vector3(), yaw: 0, fov: 50 };

  // Place the camera on its orbit, sized so the car fills the clear area.
  function orbit(snap) {
    if (seated()) {
      // Between the seats, turning the head instead of walking round the car.
      camera.position.copy(car.cockpit.seat).applyMatrix4(car.root.matrixWorld);
      camera.up.set(0, 1, 0);
      camera.rotation.set(clamp(-0.46 - gaze.y, -1.1, 0.5), car.state.yaw + gaze.x, 0, 'YXZ');
      camera.fov = clamp(74 / zoom, 30, 84);
      camera.updateProjectionMatrix();
      if (snap) camera.updateMatrixWorld();
      return;
    }
    const size = Math.max(1, car.dims.l / 2.35, car.dims.h / 1.75),
      reach = 6.5 * size * Math.max(1, 1.45 / camera.aspect),
      high = car.dims.h * 0.42;
    const d = reach * Math.cos(lift);
    // The nose points east; zero angle looks at it head on.
    eye.set(car.pos.x + d * Math.cos(angle), FLOOR + high + reach * Math.sin(lift), car.pos.z + d * Math.sin(angle));
    v.copy(eye);
    ROOM.clampPoint(eye, eye);
    // Close-ups lean towards the chosen part.
    look.set(car.pos.x, FLOOR + high, car.pos.z).add(focus);
    const near = eye.distanceTo(look);
    // Where a wall stops the camera, a wider lens keeps the framing.
    const half = (Math.tan(0.29) * reach) / near / zoom;
    camera.position.copy(eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    // Lift the car into the upper two-thirds.
    camera.rotateX(-Math.atan(half * 0.27));
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(half));
    camera.updateProjectionMatrix();
    if (snap) camera.updateMatrixWorld();
  }
  function view(a, l, z = 1) {
    // Take the shorter way round, and stay on whichever flank is facing us.
    const side = Math.sin(toAngle) < 0 ? -1 : 1,
      goal = a * side;
    toAngle += Math.atan2(Math.sin(goal - toAngle), Math.cos(goal - toAngle));
    toLift = l;
    toZoom = z;
  }
  const pad = $('turntable');
  pad.onpointerdown = (e) => {
    if (phase) return skip();
    pad.setPointerCapture(e.pointerId);
  };
  pad.onpointermove = (e) => {
    if (!pad.hasPointerCapture(e.pointerId)) return;
    idle = 0;
    if (seated()) return gaze.set(clamp(gaze.x + e.movementX * 0.004, -2.6, 2.6), clamp(gaze.y + e.movementY * -0.003, -0.8, 0.8));
    toAngle += e.movementX * 0.008;
    toLift = clamp(toLift + e.movementY * 0.005, 0.02, 0.95);
  };
  pad.onwheel = (e) => {
    e.preventDefault();
    toZoom = clamp(toZoom * Math.exp(-e.deltaY * 0.001), 0.85, 2.6);
  };
  pad.oncontextmenu = (e) => e.preventDefault();

  // Anchor points are measured off the fitted car, so they land on any body.
  function measure() {
    const { w, l, h } = car.dims,
      ray = new T.Raycaster();
    ray.layers.enable(1);
    car.root.updateMatrixWorld(true);
    const hit = (origin, direction, fallback) => {
      ray.set(v.set(...origin).applyMatrix4(car.root.matrixWorld), n.set(...direction).transformDirection(car.root.matrixWorld));
      // Ignore the ground shadow plane under the body.
      const found = ray.intersectObject(car.root, true).find((o) => {
        const p = car.root.worldToLocal(o.point.clone());
        return p.y > 0.06 && o.object.visible;
      });
      return found ? car.root.worldToLocal(found.point.clone()) : new T.Vector3(...fallback);
    };
    const hubs = car.hubs(),
      hub = (front) => hubs.find((o) => o.front === front)?.at ?? new T.Vector3(w * 0.85, 0.34, front ? -l * 0.6 : l * 0.6);
    const f = hub(true), r = hub(false);
    const point = (p, normal, sided) => ({ p, n: new T.Vector3(...normal).normalize(), sided });
    const flank = (p, x) => new T.Vector3(x, p.y, p.z);
    anchors = {
      hood: point(hit([0, h + 2, -l * 0.62], [0, -1, 0], [0, h * 0.6, -l * 0.62]), [0, 1, -0.5]),
      front: point(hit([0, h * 0.36, -l - 2], [0, 0, 1], [0, h * 0.36, -l]), [0, 0, -1]),
      splitter: point(hit([w * 0.5, 0.2, -l - 2], [0, 0, 1], [w * 0.5, 0.2, -l]), [0.3, -0.1, -1], true),
      headlights: point(hit([w * 0.72, h * 0.47, -l - 2], [0, 0, 1], [w * 0.7, h * 0.47, -l + 0.2]), [0.5, 0.1, -1], true),
      mirrors: point(new T.Vector3(w * 0.99, h * 0.67, -l * 0.24), [1, 0.2, -0.3], true),
      fenders: point(new T.Vector3(w * 0.96, f.y + 0.42, f.z + 0.12), [1, 0.4, 0], true),
      skirts: point(new T.Vector3(w * 0.97, 0.26, (f.z + r.z) / 2), [1, 0, 0], true),
      frontRim: point(flank(f, w * 0.98), [1, 0, 0], true),
      rearRim: point(flank(r, w * 0.98), [1, 0, 0], true),
      tires: point(new T.Vector3(w * 0.96, r.y + 0.29, r.z + 0.05), [1, 0, 0], true),
      rear: point(hit([0, h * 0.42, l + 2], [0, 0, -1], [0, h * 0.42, l]), [0, 0, 1]),
      doors: point(new T.Vector3(w * 0.97, h * 0.5, (f.z + r.z) / 2 - 0.3), [1, 0.1, 0], true),
      roof: point(hit([0, h + 2, 0.1], [0, -1, 0], [0, h, 0.1]), [0, 1, 0]),
      trunk: point(hit([0, h + 2, l * 0.7], [0, -1, 0], [0, h * 0.7, l * 0.7]), [0, 1, 0.5]),
      diffuser: point(hit([0, 0.24, l + 2], [0, 0, -1], [0, 0.24, l]), [0, -0.1, 1]),
      taillights: point(hit([w * 0.68, h * 0.55, l + 2], [0, 0, -1], [w * 0.68, h * 0.55, l]), [0.4, 0.1, 1], true),
      spoiler: point(hit([0, h + 2, l * 0.86], [0, -1, 0], [0, h * 0.7, l * 0.86]), [0, 1, 0.6]),
      exhaust: point(new T.Vector3(car.exhaust.x, car.exhaust.y, l), [0.2, 0, 1], true),
    };
  }
  const nodes = {};
  for (const [k, [title]] of Object.entries(choices)) {
    const b = document.createElement('button');
    b.setAttribute('aria-label', title);
    b.innerHTML = `<span>${title}</span>`;
    b.onclick = () => pick(k);
    $('nodes').append(b);
    nodes[k] = b;
  }
  function project() {
    const show = !phase && section === 'Style' && tab === 'Body' && car.hasCustoms;
    $('nodes').hidden = !show;
    if (!show) return;
    camera.updateMatrixWorld();
    const local = car.root.worldToLocal(v.copy(camera.position)),
      side = local.x < 0 ? -1 : 1,
      viewer = local.clone();
    for (const [k, b] of Object.entries(nodes)) {
      const { p, n: normal, sided } = anchors[k];
      v.copy(p);
      n.copy(normal);
      b.hidden = !car.offers(k);
      if (sided) {
        v.x = Math.abs(v.x) * side;
        n.x *= side;
      }
      b.classList.toggle('away', n.dot(ahead.copy(viewer).sub(v).normalize()) < 0.06);
      v.applyMatrix4(car.root.matrixWorld).project(camera);
      b.style.transform = `translate(${((v.x + 1) * innerWidth) / 2}px,${((1 - v.y) * innerHeight) / 2}px)`;
    }
  }

  // Cards
  const strip = $('strip');
  function card(title, note, picture, on, action, cls = '') {
    const b = document.createElement('button');
    b.className = cls;
    b.innerHTML = `${picture}<span>${title}${note ? `<small>${note}</small>` : ''}</span>`;
    if (on !== null) b.setAttribute('aria-pressed', on);
    b.onclick = action;
    strip.append(b);
    return b;
  }
  const chip = (color) => `<i class="chip" style="background:${color}"></i>`;
  function swatches(title, list, key, build) {
    for (const [name, color] of list) card(name, title, chip(color), build[key] === color, () => change({ [key]: color }));
    const custom = document.createElement('label'),
      input = Object.assign(document.createElement('input'), { type: 'color', value: build[key] });
    custom.append(input, Object.assign(document.createElement('span'), { innerHTML: `Custom<small>${title}</small>` }));
    input.oninput = () => change({ [key]: input.value }, true);
    strip.append(custom);
  }
  function rows(parent, names, current, action) {
    $(parent).replaceChildren(
      ...names.map((name) => {
        const b = document.createElement('button');
        b.textContent = name;
        b.setAttribute('aria-pressed', name === current);
        b.onclick = () => action(name);
        return b;
      }),
    );
  }
  function draw(keep) {
    const { build } = car.state,
      at = keep ? strip.scrollLeft : 0;
    rows('sections', [...host.sections, 'Style', 'Performance'], section, (name) => open(name, host.tabs?.[name]?.[0] ?? (name === 'Style' ? (car.hasCustoms ? 'Body' : 'Paint') : 'Engine')));
    if (host.sections.includes(section)) rows('tabs', host.tabs[section], tab, (name) => open(section, name));
    else if (section === 'Style') rows('tabs', car.hasCustoms ? ['Body', 'Deletes', 'Paint', 'Rims', 'Calipers', ...(car.cockpit ? ['Interior'] : []), 'Kits', 'Stance'] : ['Paint'], tab, (name) => open('Style', name));
    else rows('tabs', Object.values(performance_).map((o) => o[0]), tab, (name) => open('Performance', name));
    $('bayCoins').textContent = host.g.coins.toLocaleString() + ' ' + host.currency;
    $('saveStatus').textContent = section === 'Performance' ? host.kept : host.sections.includes(section) ? '' : 'Saved on this device';
    $('meters').hidden = section !== 'Performance';
    for (const [k, b] of Object.entries(nodes)) b.setAttribute('aria-pressed', k === zone);
    strip.replaceChildren();
    if (host.sections.includes(section))
      host.cards(section, tab, card, (keep, swapped) => {
        if (swapped) {
          $('garageCar').textContent = host.title();
          measure();
        }
        draw(keep);
      }, (text) => ($('saveStatus').textContent = text));
    else if (section === 'Performance') upgrades();
    else if (tab === 'Paint') swatches('Body', colors, 'color', build);
    else if (tab === 'Rims') swatches('Rims', alloys, 'rimColor', build);
    else if (tab === 'Calipers') swatches('Calipers', brakes, 'caliper', build);
    else if (tab === 'Interior') {
      swatches('Ambient light', lights, 'ambient', build);
      swatches('Seats', hides, 'upholstery', build);
    }
    else if (tab === 'Deletes') {
      // One tap each: off, or back on.
      for (const [k, name, at = choices[k].length - 2] of [['front', 'Front bumper'], ['rear', 'Rear bumper'], ['doors', 'Doors'], ['roof', 'Roof'], ['trunk', 'Trunk'], ['hood', 'Hood'], ['mirrors', 'Mirrors'], ['spoiler', 'Spoiler'], ['taillights', 'Clear taillights']]) {
        if (!car.offers(k)) continue;
        const on = build[k] === at, lens = k === 'taillights';
        card(name, on ? (lens ? 'Fitted' : 'Deleted') : lens ? 'Stock lenses' : 'On the car', icon(on && !lens ? 'none' : k), on, () => {
          change({ [k]: on ? 0 : at });
          view(...views[k]);
        });
      }
    } else if (tab === 'Kits')
      kits.forEach(([name, parts], i) => {
        const preset = { ...factory, ...parts };
        card(name, i ? 'Complete kit' : 'As delivered', icon(['none', 'fenders', 'spoiler', 'splitter'][i] ?? 'front'), Object.keys(preset).every((k) => kept.includes(k) || preset[k] === build[k]), () => {
          change({ ...preset, ...Object.fromEntries(kept.map((k) => [k, build[k]])) });
          view(i === 3 ? 2.4 : 0.8, 0.2);
        });
      });
    else if (tab === 'Stance') {
      for (const [k, [title, min, max, step, unit]] of Object.entries(stance)) {
        const box = document.createElement('div');
        box.className = 'slide';
        const show = (x) => (x > 0 ? '+' : '') + x + ' ' + unit;
        box.innerHTML = `<div>${title}<output>${show(build[k])}</output></div><input type="range" aria-label="${title}" min="${min}" max="${max}" step="${step}" value="${build[k]}">`;
        const input = box.lastChild;
        input.oninput = () => {
          change({ [k]: +input.value }, true);
          box.querySelector('output').textContent = show(+input.value);
        };
        strip.append(box);
      }
      card('Reset', 'All six', icon('none'), null, () => change(Object.fromEntries(Object.keys(stance).map((k) => [k, 0]))));
    } else if (zone) {
      const [title, ...options] = choices[zone];
      card('Back', '', '<i></i>', null, () => pick(null), 'back');
      options.forEach((name, i) => {
        // The splitter bolts to the bumper, so it goes when the bumper does.
        const lost = zone === 'splitter' && build.front === 3;
        card(name, lost ? 'Needs a front bumper' : title, icon(name === 'Deleted' ? 'none' : zone), build[zone] === i, () => change({ [zone]: i })).disabled = lost;
      });
    } else for (const [k, [title, ...options]] of Object.entries(choices)) if (car.offers(k)) card(title, options[build[k]], icon(k), null, () => pick(k));
    strip.scrollLeft = at;
  }
  function upgrades() {
    const [k, [title, effect, prices]] = Object.entries(performance_).find(([, o]) => o[0] === tab),
      owned = car.stage;
    grades.forEach((name, i) => {
      const have = i <= owned[k],
        b = card(name, i === owned[k] ? 'Fitted' : have ? 'Owned' : prices[i].toLocaleString() + ' ' + host.currency, icon(k), i === owned[k], () => {
          if (have) return;
          if (host.g.coins < prices[i]) {
            $('saveStatus').textContent = 'Need ' + (prices[i] - host.g.coins).toLocaleString() + ' more ' + host.currency;
            return;
          }
          host.g.coins -= prices[i];
          car.tune({ [k]: i });
          host.tuned?.();
          cue('wrench');
          draw(true);
        });
      b.title = `${title} · ${effect}`;
      b.onpointerenter = b.onfocus = () => meters({ ...owned, [k]: Math.max(i, owned[k]) });
      b.onpointerleave = b.onblur = () => meters(car.stage);
    });
    meters(owned);
  }
  function meters(stage) {
    const f = car.figures(stage);
    if ($('meters').children.length !== 4) $('meters').innerHTML = ['Top speed', 'Acceleration', 'Braking', 'Grip'].map((name) => `<div>${name}<i></i></div>`).join('');
    [f.topMph / 240, f.power / 2, f.braking / 1.6, f.grip / 1.5].forEach((x, i) => $('meters').children[i].lastChild.style.setProperty('--v', clamp(x, 0, 1)));
  }
  function open(nextSection, nextTab) {
    if ((nextTab === 'Interior') !== (tab === 'Interior')) {
      $('view').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380 });
      gaze.set(0.12, 0);
    }
    section = nextSection;
    tab = nextTab;
    zone = null;
    toFocus.set(0, 0, 0);
    if (tab === 'Rims' || tab === 'Calipers' || tab === 'Tyres' || tab === 'Brakes') view(1.15, 0.08, 1.55);
    else if (tab === 'Stance') view(1.42, 0.07, 1.05);
    else if (tab === 'Engine' || tab === 'Turbo') view(0.45, 0.32, 1.1);
    else view(0.8, 0.24);
    draw();
  }
  function pick(k) {
    zone = k;
    if (k) view(...views[k]);
    else view(0.8, 0.24);
    toFocus.set(0, 0, 0);
    if (k) {
      const { p, sided } = anchors[k];
      toFocus.copy(p);
      if (sided) toFocus.x = Math.abs(p.x) * (Math.sin(toAngle) < 0 ? -1 : 1);
      // The nose faces east here, so the car's -z becomes +x and +x becomes +z.
      toFocus.set(-toFocus.z, p.y - car.dims.h * 0.42, toFocus.x).multiplyScalar(0.62);
    }
    draw();
  }
  function change(patch, quiet) {
    car.customize({ ...car.state.build, ...patch });
    if (!quiet) {
      cue('wrench');
      draw(true);
    }
    try {
      localStorage.setItem(storage(car.state.model), JSON.stringify(car.state.build));
    } catch {
      $('saveStatus').textContent = 'This session only';
    }
  }
  for (const name of Object.keys(catalog))
    try {
      const saved = JSON.parse(localStorage.getItem(storage(name)));
      if (saved) car.builds.set(name, readBuild(saved));
      else if (name === 'Lamborghini') {
        const [color, bumper] = JSON.parse(localStorage.getItem('harbor.paint') || '[]');
        car.builds.set(name, readBuild({ color, rear: bumper === false ? 3 : 0 }));
      }
    } catch {}
  if (car.builds.has(car.state.model)) car.customize(car.builds.get(car.state.model));

  // Arrival: the car rolls in under the shutter, which drops behind it.
  const DRIVE = 2.7, DROP = 1.9, FALL = 1.95, SETTLE = 4.15, DONE = 5.5;
  function place(x, z, yaw) {
    car.pos.set(x, lerp(0, FLOOR, clamp((x - 15) / 3, 0, 1)), z);
    car.state.yaw = car.root.rotation.y = yaw;
  }
  function arrive(dt) {
    const was = clock;
    clock += dt;
    // A braking curve: quick through the door, gentle to the mark.
    const k = clamp(clock / DRIVE, 0, 1),
      s = 1 - Math.pow(1 - k, 2.3),
      x = lerp(from0.at.x, garage.x, s),
      z = lerp(from0.at.z, garage.z, ease(k * 1.2));
    car.roll(x - travelled, (1 - k) * from0.yaw * 0.6);
    travelled = x;
    place(x, z, -Math.PI / 2 + from0.yaw * (1 - ease(k * 1.25)));
    if (was < DROP && clock >= DROP) cue('shutter');
    shutter.set(1 - Math.pow(clamp((clock - DROP) / FALL, 0, 1), 1.25));
    if (was < DROP + FALL && clock >= DROP + FALL) cue('latch');
    // A low shot from the back wall, then a move to the turntable.
    const u = ease((clock - SETTLE + 0.35) / (DONE - SETTLE + 0.35)),
      shake = clock > DROP + FALL ? 0.03 * Math.exp((DROP + FALL - clock) * 9) * Math.sin(clock * 90) : 0;
    angle = toAngle = 0.8;
    lift = toLift = 0.24;
    zoom = toZoom = 1;
    orbit();
    from.copy(camera.position);
    turn.copy(camera.quaternion);
    const fov = camera.fov;
    camera.position.set(41.6 - 0.9 * ease(clock / 4), 1.05 + 0.4 * ease(clock / 4), garage.z + 5.4);
    camera.lookAt(lerp(18, garage.x - 1.5, ease(clock / 3.4)), 1.15, garage.z - 0.4);
    camera.position.lerp(from, u);
    camera.quaternion.slerp(turn, u);
    camera.position.y += shake;
    camera.fov = lerp(48, fov, u);
    camera.updateProjectionMatrix();
    if (clock >= DONE) {
      phase = '';
      shutter.set(0);
      measure();
      $('garage').classList.remove('busy');
      draw();
    }
  }
  // Departure: the car has been turned to face the street as the shutter lifts.
  function depart(dt) {
    clock += dt;
    shutter.set(ease(clock / 1.5));
    car.follow(0, true, 56);
    if (clock > 1.45) {
      shutter.set(1);
      phase = '';
      host.leave();
    }
  }
  function skip() {
    if (phase === 'arrive') clock = Math.max(clock, DONE - 0.01);
  }
  function exit() {
    if (phase) return skip();
    phase = 'depart';
    clock = 0;
    $('garage').classList.add('busy');
    $('nodes').hidden = true;
    $('view').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450 });
    place(garage.x - 1, garage.z, Math.PI / 2);
    car.update(0, new Set());
    cue('shutter');
  }
  $('leave').onclick = exit;
  return {
    frame() {
      if (!phase) orbit(true);
    },
    update(dt) {
      if (phase === 'arrive') arrive(dt);
      else if (phase === 'depart') depart(dt);
      else {
        // Drift slowly when nobody is touching the view.
        idle += dt;
        if (idle > 14 && !zone && tab === 'Paint') toAngle += dt * 0.12;
        angle = damp(angle, toAngle, 6, dt);
        lift = damp(lift, toLift, 6, dt);
        zoom = damp(zoom, toZoom, 6, dt);
        focus.lerp(toFocus, 1 - Math.exp(-6 * dt));
        orbit();
      }
      project();
    },
    key(k) {
      if (phase) {
        if (['Enter', 'NumpadEnter', 'Escape', 'Space'].includes(k)) skip();
        return true;
      }
      if (k === 'Escape') {
        if (zone) pick(null);
        else exit();
        return true;
      }
      if (k === 'ArrowLeft' || k === 'ArrowRight') {
        if (document.activeElement?.type === 'range') return false;
        const cards = [...strip.querySelectorAll('button,input')],
          i = cards.indexOf(document.activeElement);
        cards[clamp(i + (k === 'ArrowRight' ? 1 : -1), 0, cards.length - 1)]?.focus();
        return true;
      }
      // Enter and Space press the focused card natively.
      return !['Enter', 'NumpadEnter', 'Space', 'Tab'].includes(k);
    },
    // Let go of a visiting mode when it closes.
    forget() {
      host = city;
      strip.replaceChildren();
    },
    // `next` is another bay's host; without one this is the city's.
    open(next) {
      host = next ?? city;
      section = host.first;
      tab = host.tabs?.[section]?.[0] ?? (car.hasCustoms ? 'Body' : 'Paint');
      $('leave').textContent = host.leaveLabel;
      zone = null;
      focus.set(0, 0, 0);
      toFocus.set(0, 0, 0);
      idle = 0;
      phase = 'arrive';
      clock = 0;
      $('garage').classList.add('busy');
      $('nodes').hidden = true;
      $('garageCar').textContent = host.title?.() ?? (car.state.model === 'Lamborghini' ? 'Lamborghini Huracán' : car.state.model);
      if (host.quick) {
        // Already parked: straight to the turntable.
        phase = '';
        place(garage.x, garage.z, -Math.PI / 2);
        Object.assign(car.state, { speed: 0, steer: 0, gas: false, flare: 0, brake: false });
        car.update(0, new Set());
        shutter.set(0);
        angle = toAngle = 0.82;
        lift = toLift = 0.24;
        zoom = toZoom = 1;
        car.root.updateMatrixWorld(true);
        orbit(true);
        measure();
        $('garage').classList.remove('busy');
        draw();
        return;
      }
      // Pick up the car from the apron so the whole drive through the door is seen.
      from0.at.set(8 - car.dims.l, 0, car.pos.z);
      const yaw = car.state.yaw + Math.PI / 2;
      from0.yaw = clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)), -0.3, 0.3);
      travelled = from0.at.x;
      Object.assign(car.state, { speed: 0, steer: 0, gas: false, flare: 0, brake: false });
      car.update(0, new Set());
      shutter.set(1);
      arrive(0);
    },
  };
}
