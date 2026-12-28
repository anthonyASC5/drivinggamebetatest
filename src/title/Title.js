// The page's half of the title screen: where everything goes, what is being
// pointed at, and the sound of the storm. The picture comes from Stage.js,
// which runs in a worker.
const $ = (id) => document.getElementById(id);
const base = new URL('./', document.baseURI).href;

// Card outlines on the poster, clockwise from the top left corner.
const outlines = [
  [[217, 290], [265, 249], [823, 290], [855, 322], [812, 652], [778, 698], [164, 731], [125, 690]],
  [[888, 331], [919, 303], [1380, 325], [1407, 352], [1427, 642], [1402, 682], [878, 689], [845, 656]],
];
const feet = [{ foot: 132, tab: 0, tilt: -1.6 }, { foot: 92, tab: -26, tilt: -0.6 }];
const wide = { w: 1672, h: 941, logo: 843, move: [[0, 0, 1], [0, 0, 1]] };
// Upright windows stack the two cards instead.
const tall = { w: 780, h: 1330, logo: 390, move: [[-100, 10, 1], [-706, 430, 0.965]] };

// Workers have no import map, so the modules are handed over with their
// imports already written out as addresses.
const vendor = base + 'vendor/three-0.174.0/', made = new Map();
function module(url) {
  if (made.has(url)) return made.get(url);
  const job = (async () => {
    const reply = await fetch(url);
    if (!reply.ok) throw Error(url + ' ' + reply.status);
    let code = await reply.text();
    const wanted = new Set([...code.matchAll(/\bfrom\s*(['"])(three|three\/addons\/[\w./-]+|\.\.?\/[\w./-]+)\1/g)].map((m) => m[2]));
    for (const name of wanted) {
      const to = name === 'three' ? vendor + 'three.module.min.js' : await module(name.startsWith('three/addons/') ? vendor + name.slice(13) : new URL(name, url).href);
      code = code.replaceAll(`'${name}'`, `'${to}'`).replaceAll(`"${name}"`, `"${to}"`);
    }
    return URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  })();
  made.set(url, job);
  return job;
}

let worker = null, ready = false, showing = false, focus = 0, layout = null, isSettled = false, level = 0.7;
const post = (type, more) => worker?.postMessage({ type, ...more });
function measure() {
  const w = innerWidth, h = Math.max(1, innerHeight), p = w / h < 1 ? tall : wide, k = Math.min(w / p.w, h / p.h), ox = (w - p.w * k) / 2, oy = (h - p.h * k) / 2;
  const root = $('titleMenu').style, set = (el, values) => Object.entries(values).forEach(([n, v]) => el.setProperty('--' + n, v));
  set(root, { k, ox, oy, pw: p.w, ph: p.h, lx: p.logo });
  // The corner buttons stay legible in small windows.
  const u = Math.max(k, Math.min(0.72, w / 760));
  document.body.style.setProperty('--u', u);
  const cards = outlines.map((points, i) => {
    const [dx, dy, s] = p.move[i], at = points.map(([x, y]) => [x * s + dx, y * s + dy]), xs = at.map((q) => q[0]), ys = at.map((q) => q[1]);
    const x = Math.min(...xs), y = Math.min(...ys), cw = Math.max(...xs) - x, ch = Math.max(...ys) - y;
    const b = $(i ? 'modeRoad' : 'modeCity').style;
    set(b, { x, y, w: cw, h: ch, foot: feet[i].foot, tab: feet[i].tab, tilt: feet[i].tilt + 'deg', shape: at.map((q) => `${(((q[0] - x) / cw) * 100).toFixed(2)}% ${(((q[1] - y) / ch) * 100).toFixed(2)}%`).join(',') });
    return { points: at.map((q) => [ox + q[0] * k, oy + q[1] * k]), box: [ox + x * k, oy + y * k, ox + (x + cw) * k, oy + (y + ch) * k], unit: k, to: +(i === focus) };
  });
  return (layout = { size: { w, h, dpr: devicePixelRatio || 1 }, cards });
}
function choose(i) {
  if (i === focus) return;
  focus = i;
  $('modeCity').classList.toggle('on', !i);
  $('modeRoad').classList.toggle('on', !!i);
  post('focus', { card: i });
}

// Rain on the street and thunder after each flash. A page may only make noise
// once somebody has touched it.
let ear = null;
function listen() {
  if (ear || !showing) return ear?.c.resume();
  const c = new AudioContext(), out = c.createGain(), hiss = c.createBuffer(2, c.sampleRate * 3, c.sampleRate);
  for (let k = 0; k < 2; k++) {
    const d = hiss.getChannelData(k);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  out.gain.value = 0;
  out.connect(c.destination);
  const noise = (type, hz, q = 0.7) => {
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = hiss;
    src.loop = true;
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    src.connect(f).connect(g).connect(out);
    src.start(0, Math.random() * 2);
    return { src, f: f.frequency, g: g.gain };
  };
  noise('highpass', 2600).g.value = 0.018;
  noise('bandpass', 700, 0.5).g.value = 0.03;
  noise('lowpass', 120).g.value = 0.05;
  ear = { c, out, noise };
  loud();
}
function loud() {
  if (!ear) return;
  if (showing) ear.c.resume();
  ear.out.gain.setTargetAtTime(showing ? level : 0, ear.c.currentTime, showing ? 0.5 : 0.12);
  if (!showing) setTimeout(() => !showing && ear.c.suspend(), 700);
}
function thunder(near) {
  if (!ear || !showing) return;
  const t = ear.c.currentTime + 0.25 + (1 - near) * 2.2;
  for (const [type, hz, peak, attack, length] of [['lowpass', 95, 0.9, 0.05, 4.2], ['lowpass', 240, 0.45, 0.02, 2.4], ['bandpass', 900, 0.12 * near, 0.005, 0.5]]) {
    const { src, f, g } = ear.noise(type, hz);
    g.value = 0;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(peak * near, t + attack);
    // It rolls: a few lesser swells as it dies.
    for (let i = 1; i < 6; i++) g.linearRampToValueAtTime(peak * near * (1 - i / 6) ** 2 * (0.5 + Math.random()), t + (length * i) / 6);
    g.linearRampToValueAtTime(0, t + length);
    f.setValueAtTime(hz * 1.6, t);
    f.exponentialRampToValueAtTime(hz * 0.6, t + length);
    src.stop(t + length + 0.1);
  }
}
function check() {
  const at = document.body.dataset.screen, was = showing;
  const here = ['titleMenu', 'cityMenu'].includes(at) || (was && ['updates', 'controls'].includes(at));
  showing = here && $('loading').hidden && !document.body.dataset.place;
  document.body.classList.toggle('titled', here);
  post('plain', { on: at !== 'titleMenu' });
  if (showing === was) return;
  post('show', { on: showing });
  loud();
}
async function start() {
  const canvas = $('titleView');
  if (!canvas.transferControlToOffscreen || !window.Worker) throw Error('No background drawing in this browser');
  const url = await module(base + 'src/title/Stage.js');
  worker = new Worker(url, { type: 'module' });
  const over = canvas.transferControlToOffscreen();
  await new Promise((done, fail) => {
    worker.onerror = (e) => fail(Error(e.message || 'Title worker'));
    worker.onmessage = ({ data }) => {
      if (data.type === 'hello') worker.postMessage({ type: 'start', view: over, base, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, ...layout }, [over]);
      if (data.type === 'failed') fail(Error(data.why));
      if (data.type === 'strike') thunder(data.near);
      if (data.type === 'ready') {
        ready = true;
        document.body.classList.add('live');
        if (isSettled) post('settled');
        done();
      }
      title.heard?.(data);
    };
    post('show', { on: showing });
  });
}
export const title = {
  begin() {
    measure();
    check();
    for (const [i, id] of ['modeCity', 'modeRoad'].entries()) {
      $(id).addEventListener('pointerenter', () => choose(i));
      $(id).addEventListener('focus', () => choose(i));
    }
    window.addEventListener('resize', () => post('layout', measure()));
    window.addEventListener('pointermove', (e) => showing && post('point', { x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1 }));
    for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, listen);
    const watch = new MutationObserver(check);
    watch.observe(document.body, { attributes: true, attributeFilter: ['data-screen', 'data-place'] });
    watch.observe($('loading'), { attributes: true, attributeFilter: ['hidden'] });
    // A mark on Updates until this version's notes have been opened.
    const version = document.querySelector('#titleMenu .version').textContent, badge = document.querySelector('#titleUpdates em');
    try {
      badge.hidden = localStorage.getItem('dcd.notes') === version;
    } catch {
      badge.hidden = true;
    }
    $('titleUpdates').addEventListener('click', () => {
      badge.hidden = true;
      try {
        localStorage.setItem('dcd.notes', version);
      } catch {
        // It will be marked again next time.
      }
    });
    // Without the worker the still pictures stay, and everything works.
    start().catch((e) => {
      console.warn('Title picture is still:', e.message);
      worker?.terminate();
      worker = null;
    });
  },
  volume(v) {
    level = Math.min(1, v);
    loud();
  },
  settled() {
    isSettled = true;
    if (ready) post('settled');
  },
  post,
};
