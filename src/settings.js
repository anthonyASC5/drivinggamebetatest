const presets = {
  Low: { scale: 0.75, planar: false, ssr: false, clouds: false, count: 2000, bloom: false, shadows: 512 },
  Medium: { scale: 1, planar: true, ssr: false, clouds: true, count: 4000, bloom: true, shadows: 1024 },
  High: { scale: 1, planar: true, ssr: true, clouds: true, count: 8000, bloom: true, shadows: 2048 },
};
export function settings(onChange) {
  const s = {
    quality: 'Medium',
    ...presets.Medium,
    aa: 'Temporal',
    adaptive: true,
    day: false,
    fov: 56,
    environment: true,
    fog: true,
    density: 0.004,
    tint: '#997757',
    height: 65,
    coverage: 0.53,
    cloudDensity: 1,
    wind: 7,
    base: 270,
    top: 570,
    sun: 22,
    rain: false,
    spray: true,
    sparks: true,
    dust: true,
    blur: false,
    grain: true,
    dof: false,
    motion: true,
    skyQuality: 'Preset',
    mirrorQuality: 'Half',
    maxZombies: 40,
    rpm: 570,
    damage: 39,
    volumeSteps: 6,
    ao: true,
    fringe: false,
    vignette: true,
    storm: true,
    debug: 'Beauty',
  };
  const $ = (id) => document.getElementById(id),
    panel = $('panel');
  try {
    Object.assign(s, JSON.parse(localStorage.getItem('harbor.graphics.v1')));
  } catch {}
  const rows = [
    ['quality', 'Preset', Object.keys(presets)],
    ['day', 'Daylight'],
    ['aa', 'Anti-aliasing', ['Temporal', 'SMAA']],
    ['fov', 'Field of view', 42, 80, 1],
    ['scale', 'Render scale', 0.5, 1.25, 0.05],
    ['adaptive', 'Adaptive resolution'],
    ['debug', 'View', ['Beauty', 'Depth', 'Normals', 'SSR hits', 'Cloud density']],
    'Survival',
    ['maxZombies', 'Maximum infected', 1, 40, 1],
    ['damage', 'Rifle damage', 10, 100, 1],
    ['rpm', 'Rifle rounds per minute', 180, 780, 30],
    ['storm', 'Thunderstorms'],
    ['shadows', 'Shadow resolution', 512, 2048, 512],
    ['volumeSteps', 'Volume steps', 0, 12, 2],
    ['ao', 'Ambient occlusion'],
    ['fringe', 'Chromatic aberration'],
    ['vignette', 'Vignette'],
    'Reflections',
    ['mirrorQuality', 'Resolution', ['Quarter', 'Half', 'Full']],
    ['environment', 'Environment'],
    ['planar', 'Planar road'],
    ['ssr', 'Screen space'],
    'Atmosphere',
    ['fog', 'Absorption & haze'],
    ['density', 'Density', 0, 0.012, 0.0005],
    ['tint', 'Absorption tint', 'color'],
    ['height', 'Fog height', 5, 200, 5],
    ['skyQuality', 'Cloud quality', ['Preset', 'Quarter', 'Half']],
    ['clouds', 'Volumetric clouds'],
    ['coverage', 'Coverage', 0.1, 0.95, 0.01],
    ['cloudDensity', 'Cloud density', 0.1, 3, 0.1],
    ['wind', 'Wind', 0, 40, 1],
    ['base', 'Cloud base (m)', 80, 350, 10],
    ['top', 'Cloud top (m)', 370, 950, 10],
    ['sun', 'Sun direction', -180, 180, 1],
    'Particles',
    ['count', 'Particle budget', 0, 8000, 500],
    ['spray', 'Tire spray'],
    ['dust', 'Dust'],
    ['rain', 'Rain'],
    ['sparks', 'Exhaust'],
    'Lens',
    ['bloom', 'Light bloom'],
    ['blur', 'Speed blur'],
    ['motion', 'Camera motion blur'],
    ['grain', 'Film grain'],
    ['dof', 'Depth of field'],
  ];
  const controls = {};
  function refresh() {
    for (const [key, input] of Object.entries(controls)) {
      if (input.type === 'checkbox') input.checked = s[key];
      else input.value = s[key];
      if (input.type === 'range') input.previousSibling.textContent = s[key];
    }
    $('day').classList.toggle('active', s.day);
    $('gear').classList.toggle('active', !panel.hidden);
  }
  function change(key, value) {
    s[key] = value;
    if (key === 'quality') Object.assign(s, presets[value], { environment: true });
    refresh();
    onChange(key);
    try {
      localStorage.setItem('harbor.graphics.v1', JSON.stringify({ ...s, debug: 'Beauty' }));
    } catch {}
  }
  for (const row of rows) {
    if (typeof row === 'string') {
      const h = document.createElement('h3');
      h.textContent = row;
      $('options').append(h);
      continue;
    }
    const [k, title, type, max, step] = row;
    const l = document.createElement('label');
    l.textContent = title;
    const i = document.createElement(Array.isArray(type) ? 'select' : 'input');
    i.id = 'opt-' + k;
    if (Array.isArray(type)) for (const v of type) i.add(new Option(v, v));
    else if (typeof type === 'number') {
      Object.assign(i, { type: 'range', min: type, max, step });
      l.append(document.createElement('output'));
    } else i.type = type || 'checkbox';
    i.oninput = () => change(k, i.type === 'checkbox' ? i.checked : i.type === 'range' ? +i.value : i.value);
    controls[k] = i;
    l.append(i);
    $('options').append(l);
  }
  function toggle() {
    panel.hidden = !panel.hidden;
    refresh();
    document.activeElement.blur();
  }
  $('day').onclick = () => change('day', !s.day);
  $('gear').onclick = $('close').onclick = toggle;
  refresh();
  return { s, toggle, panel };
}
