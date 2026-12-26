import { choices, factory, kits, stance } from '../Customs.js';

export function garageUI(camera, car) {
  const $ = (id) => document.getElementById(id);
  const storage = 'harbor.customs.v1';
  let angle = 0.82,
    lift = 0.32,
    zoom = 1;
  function frame() {
    const { x, y, z } = car.pos;
    const w = innerWidth,
      h = innerHeight,
      compact = w / h <= 1.2;
    const box = $('garage').querySelector('.sheet').getBoundingClientRect();
    const width = compact ? w : w - box.right;
    const height = compact ? box.top : h;
    const dist = 5.65,
      d = dist * Math.cos(lift);
    const fit = Math.max(6.32 / width, (3.5 + 1.74 * lift) / height) * h;
    camera.fov = (Math.atan(fit / (2 * dist * zoom)) * 360) / Math.PI;
    camera.position.set(x + d * Math.cos(angle), y + 0.6 + dist * Math.sin(lift), z + d * Math.sin(angle));
    camera.lookAt(x, y + 0.6, z);
    camera.setViewOffset(w, h, (width - w) / 2, (h - height) / 2 + height * 0.043, w, h);
  }
  function inspect(a, pitch = 0.25) {
    angle = a;
    lift = pitch;
    zoom = 1;
    frame();
  }
  const turn = $('turntable');
  turn.onpointerdown = (e) => turn.setPointerCapture(e.pointerId);
  turn.onpointermove = (e) => {
    if (!turn.hasPointerCapture(e.pointerId)) return;
    angle += e.movementX * 0.009;
    lift = Math.max(-0.035, Math.min(0.86, lift + e.movementY * 0.006));
    frame();
  };
  turn.onwheel = (e) => {
    e.preventDefault();
    zoom = Math.max(0.82, Math.min(2.3, zoom * Math.exp(-e.deltaY * 0.001)));
    frame();
  };
  turn.oncontextmenu = (e) => e.preventDefault();
  [...$('angles').querySelectorAll('button')].forEach(
    (b, i) => (b.onclick = () => inspect((i * Math.PI) / 2, 0.15)),
  );
  function button(parent, text, fn) {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = fn;
    $(parent).append(b);
    return b;
  }
  const tabs = ['Build', 'Body', 'Wheels', 'Stance'];
  function tab(name) {
    for (const [i, k] of tabs.entries()) {
      $(k).hidden = k !== name;
      $('tabs').children[i].setAttribute('aria-pressed', name === k);
    }
    $('catalog').scrollTop = 0;
    if (name === 'Wheels' || name === 'Stance') inspect(1.38, 0.104);
    else inspect(0.83, 0.31);
  }
  for (const name of tabs) button('tabs', name, () => tab(name));
  const colors = ['#ffb300', '#ed343b', '#b7f235', '#1295ed', '#9241ee', '#eaf1f6', '#171a1f'];
  for (const color of colors) {
    const b = button('swatches', '', () => change({ color }));
    b.title = color;
    b.setAttribute('aria-label', color);
    b.style.background = color;
  }
  const kitButtons = kits.map(([name, parts], i) => {
    const b = button('kits', name, () => {
      change({ ...factory, ...parts, color: car.state.color });
      inspect(i === 3 ? 2.39 : 0.85, 0.218);
    });
    const code = document.createElement('span');
    code.textContent = ['OEM', '01', '02', '03'][i];
    b.prepend(code);
    return b;
  });
  function field(parent, k, title, input) {
    const label = document.createElement('label');
    label.htmlFor = k;
    label.textContent = title;
    input.id = k;
    label.append(input);
    $(parent).append(label);
    return input;
  }
  for (const [k, [name, ...values]] of Object.entries(choices)) {
    const parent = ['frontRim', 'rearRim', 'tires'].includes(k) ? 'Wheels' : 'Body';
    const sel = field(parent, k, name, document.createElement('select'));
    values.forEach((v, i) => sel.add(new Option(v, i)));
    sel.onchange = () => {
      change({ [k]: +sel.value });
      if (parent === 'Wheels') inspect(k === 'rearRim' ? 1.86 : 1.29, 0.115);
      else if (['rear', 'spoiler', 'diffuser', 'taillights'].includes(k)) inspect(2.65, 0.238);
      else if (['fenders', 'skirts', 'mirrors'].includes(k)) inspect(1.27, 0.16);
      else inspect(0.51, k === 'hood' ? 0.585 : 0.21);
    };
  }
  $('Body').insertAdjacentHTML('beforeend', '<p>Removing the front bumper also takes off its splitter.</p>');
  for (const [k, title] of [
    ['caliper', 'Brake calipers'],
    ['rimColor', 'Rim finish'],
  ]) {
    field('Wheels', k, title, document.createElement('input')).type = 'color';
    $(k).oninput = () => change({ [k]: $(k).value });
  }
  $('paint').oninput = () => change({ color: $('paint').value });
  for (const [k, [title, min, max, step]] of Object.entries(stance)) {
    const input = field('Stance', k, title, document.createElement('input'));
    Object.assign(input, { type: 'range', min, max, step });
    const value = document.createElement('output');
    value.id = k + 'Value';
    input.before(value);
    input.oninput = () => change({ [k]: +input.value });
  }
  $('Stance').insertAdjacentHTML(
    'beforeend',
    '<p>Positive rake raises the rear. Track adjusts the full axle width. These settings affect appearance only.</p>',
  );
  button('Stance', 'Reset stance', () => change(Object.fromEntries(Object.keys(stance).map((k) => [k, 0]))));
  function refresh() {
    const build = car.state.build;
    for (const [k, v] of Object.entries(build)) {
      const el = $(k === 'color' ? 'paint' : k);
      if (el.value !== String(v)) el.value = v;
      if (stance[k]) $(k + 'Value').textContent = (v > 0 ? '+' : '') + v + stance[k][4];
    }
    $('splitter').disabled = build.front === 3;
    if (build.front === 3) $('splitter').value = 3;
    for (const b of $('swatches').children) b.setAttribute('aria-pressed', b.title === build.color);
    kitButtons.forEach((b, i) => {
      const preset = { ...factory, ...kits[i][1] };
      b.setAttribute(
        'aria-pressed',
        Object.keys(preset).every((k) => k === 'color' || preset[k] === build[k]),
      );
    });
  }
  function change(patch) {
    car.customize({ ...car.state.build, ...patch });
    refresh();
    try {
      localStorage.setItem(storage, JSON.stringify(car.state.build));
    } catch {
      $('saveStatus').textContent = 'Session only · Reverse out with S';
    }
  }
  try {
    const saved = JSON.parse(localStorage.getItem(storage));
    if (saved) car.customize(saved);
    else {
      const [color, bumper] = JSON.parse(localStorage.getItem('harbor.paint') || '[]');
      car.customize({ color, rear: bumper === false ? 3 : 0 });
    }
  } catch {}
  return {
    frame,
    open() {
      refresh();
      tab('Build');
      if (!car.hasCustoms) $('saveStatus').textContent = 'Custom parts require the Huracán model.';
    },
  };
}
