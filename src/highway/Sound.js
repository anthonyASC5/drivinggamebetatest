import { beat } from '../places/Beat.js';

// The road's own sounds, layered over the engine the city already has: wind,
// five passing cars with a real Doppler shift, tunnels, joints, rain and horns.
const VOICES = 5, SPEED_OF_SOUND = 343;
export function highwaySound(sound) {
  const c = sound.context, out = sound.out;
  if (!c || !out) return new Proxy({ playing: false }, { get: (o, k) => (k in o ? o[k] : () => {}) });
  const alive = [], loop = (rate = 1) => {
    const n = c.createBufferSource();
    n.buffer = sound.noise;
    n.loop = true;
    n.playbackRate.value = rate;
    n.start(0, Math.random() * 2);
    alive.push(n);
    return n;
  };
  let bus = null;
  const gain = (v = 0, to = bus) => {
    const g = c.createGain();
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  };
  const filter = (type) => Object.assign(c.createBiquadFilter(), { type }), set = (f, hz, q) => ((f.frequency.value = hz), (f.Q.value = q), f);
  bus = gain(1, out);
  // Tunnel: everything the player hears is also sent through a concrete tube.
  const master = sound.master, echo = c.createConvolver(), wet = c.createGain(), length = Math.floor(c.sampleRate * 1.9), room = c.createBuffer(2, length, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = room.getChannelData(ch);
    for (let i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-i / length) * 5.2) * (i < c.sampleRate * 0.012 ? 0 : 1);
  }
  echo.buffer = room;
  wet.gain.value = 0;
  echo.connect(wet).connect(c.destination);
  let echoing = false;
  // Wind and rain.
  const windTone = set(filter('bandpass'), 500, 0.5), windGain = gain(), rush = set(filter('highpass'), 2600, 0.5), rushGain = gain(), tyreTone = set(filter('bandpass'), 900, 0.8), tyreGain = gain(), rainTone = set(filter('highpass'), 1800, 0.4), rainGain = gain();
  loop(0.8).connect(windTone).connect(windGain);
  loop(1.1).connect(rush).connect(rushGain);
  loop(1.3).connect(tyreTone).connect(tyreGain);
  loop(0.9).connect(rainTone).connect(rainGain);
  // Passing cars. A voice is a low engine note and a rush of tyres, panned.
  const voices = Array.from({ length: VOICES }, () => {
    const pan = c.createStereoPanner(), g = gain(0, null), tone = c.createOscillator(), low = c.createOscillator(), hiss = loop(1), f = set(filter('bandpass'), 700, 0.7), a = gain(0.32, g), b = gain(0.9, g), low_ = gain(0.3, g);
    tone.type = 'sawtooth';
    low.type = 'triangle';
    const soft = set(filter('lowpass'), 620, 0.6);
    tone.connect(soft).connect(a);
    low.connect(low_);
    hiss.connect(f).connect(b);
    g.connect(pan).connect(bus);
    tone.start();
    low.start();
    alive.push(tone, low);
    return { pan, g, tone, low, hiss, f, car: null, base: 70 };
  });
  const near = [];
  const tune = beat(sound);
  let radio = false, lastJoint = -1;
  function burst(type, hz, q, vol, len, at = 0) {
    const n = c.createBufferSource(), f = set(filter(type), hz, q), g = gain(0), t = c.currentTime + at;
    n.buffer = sound.noise;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    n.connect(f).connect(g);
    n.start(t, Math.random() * 2, len + 0.02);
  }
  function tone(type, from, to, vol, len, at = 0, pan = 0) {
    const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), t = c.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.setValueAtTime(vol, t + len * 0.75);
    g.gain.linearRampToValueAtTime(0.0001, t + len);
    p.pan.value = pan;
    o.connect(g).connect(p).connect(bus);
    o.start(t);
    o.stop(t + len + 0.02);
  }
  return {
    update({ me, cars, speed, cover, rain, wet: water, active, listener, right }) {
      const t = c.currentTime, u = Math.min(1.4, speed / 70), on = active ? 1 : 0;
      windGain.gain.setTargetAtTime(on * 0.2 * u ** 2.2, t, 0.12);
      windTone.frequency.setTargetAtTime(260 + 900 * u, t, 0.15);
      rushGain.gain.setTargetAtTime(on * 0.06 * u ** 3, t, 0.12);
      tyreGain.gain.setTargetAtTime(on * (0.05 * Math.min(1, u) + 0.07 * water * Math.min(1, u)), t, 0.12);
      tyreTone.frequency.setTargetAtTime(500 + 700 * u + 1500 * water, t, 0.15);
      rainGain.gain.setTargetAtTime(on * 0.055 * rain * (1 - cover), t, 0.3);
      // The convolver only runs while there is a tunnel to hear.
      const inside = active && cover > 0.03;
      if (inside !== echoing && master) {
        if (inside) master.connect(echo);
        else master.disconnect(echo);
        echoing = inside;
      }
      wet.gain.setTargetAtTime(inside ? cover * 0.34 : 0, t, 0.2);
      near.length = 0;
      for (const car of cars) {
        const x = car.x - listener.x, y = car.y - listener.y, z = car.z - listener.z, r = Math.hypot(x, y, z);
        if (r < 75) near.push({ car, x, z, r });
      }
      near.sort((a, b) => a.r - b.r);
      near.length = Math.min(VOICES, near.length);
      // A voice stays with its car, so a pass is one continuous sound.
      const taken = new Set();
      for (const v of voices) if (v.car && near.some((n) => n.car === v.car)) taken.add(v.car);
        else v.car = null;
      for (const n of near) {
        if (taken.has(n.car)) continue;
        const v = voices.find((o) => !o.car);
        if (!v) break;
        v.car = n.car;
        v.base = n.car.model.heavy ? 38 + (n.car.id % 9) : 62 + (n.car.id % 40);
        taken.add(n.car);
      }
      for (const v of voices) {
        const n = near.find((o) => o.car === v.car);
        if (!n || !active) {
          v.g.gain.setTargetAtTime(0, t, 0.09);
          continue;
        }
        const way = n.car.way ?? 1, cv = n.car.v * way, along = n.car.s - me.s, closing = (along / Math.max(1, n.r)) * (cv - speed), shift = Math.min(1.6, Math.max(0.62, SPEED_OF_SOUND / (SPEED_OF_SOUND + closing)));
        v.g.gain.setTargetAtTime(Math.min(0.5, (n.car.model.heavy ? 3.4 : 2.1) / (3 + n.r)) * Math.min(1, 0.25 + (n.car.v + Math.abs(speed - cv)) / 60), t, 0.05);
        v.pan.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, (n.x * right.x + n.z * right.z) / Math.max(3, n.r))), t, 0.04);
        const hz = (v.base * (0.7 + n.car.v / 45)) * shift;
        v.tone.frequency.setTargetAtTime(hz, t, 0.03);
        v.low.frequency.setTargetAtTime(hz / 2, t, 0.03);
        v.f.frequency.setTargetAtTime((600 + n.car.v * 16) * shift, t, 0.03);
      }
    },
    hit(force) {
      const k = Math.min(1, force / 22);
      tone('sine', 130, 34, 0.35 + 0.5 * k, 0.3);
      burst('lowpass', 700, 0.7, 0.5 + 0.6 * k, 0.24);
      burst('bandpass', 2400, 2, 0.2 + 0.4 * k, 0.18);
      if (k > 0.3) for (let i = 0; i < 8 + 22 * k; i++) burst('bandpass', 2800 + Math.random() * 5200, 9, 0.1 + Math.random() * 0.16, 0.05, Math.random() * 0.5 * k);
    },
    scrape: () => burst('bandpass', 1700 + Math.random() * 1600, 3, 0.14, 0.09),
    horn(car, me) {
      const low = car.model.heavy, pan = Math.max(-0.8, Math.min(0.8, (car.d - me.d) / 6)), at = Math.random() * 0.25, len = 0.3 + Math.random() * 0.55;
      for (const hz of low ? [185, 233, 277] : [410, 512]) tone('sawtooth', hz, hz * 0.94, low ? 0.05 : 0.035, len, at, pan);
    },
    // Bridge decks are laid in sections: two axles, two knocks.
    joint(s, speed, wheelbase) {
      const k = Math.floor(s / 25);
      if (k === lastJoint || speed < 4) return;
      lastJoint = k;
      for (const at of [0, wheelbase / speed]) {
        burst('lowpass', 240, 1.2, 0.34, 0.07, at);
        burst('bandpass', 1100, 3, 0.07, 0.03, at);
      }
    },
    gear: () => burst('bandpass', 420, 2, 0.12, 0.06),
    pop: () => { for (let i = 0; i < 3; i++) burst('lowpass', 520, 1, 0.32, 0.05, i * 0.06 + Math.random() * 0.03); },
    chime(points) {
      const hz = points >= 1000 ? 1320 : points >= 500 ? 1100 : points >= 250 ? 880 : 660;
      tone('sine', hz, hz * 1.002, 0.045, 0.16);
      if (points >= 500) tone('sine', hz * 1.5, hz * 1.5, 0.035, 0.22, 0.07);
    },
    thunder() {
      burst('lowpass', 130, 0.8, 1.1, 2.6);
      burst('lowpass', 420, 0.7, 0.4, 0.7);
    },
    radio(on) {
      radio = on;
      if (on) tune.play();
      else tune.stop(0.6);
    },
    get playing() { return radio; },
    hush() {
      for (const v of voices) v.g.gain.setTargetAtTime(0, c.currentTime, 0.05);
      for (const g of [windGain, rushGain, tyreGain, rainGain, wet]) g.gain.setTargetAtTime(0, c.currentTime, 0.08);
    },
    dispose() {
      tune.stop(0.2);
      if (echoing) master.disconnect(echo);
      for (const n of alive) n.stop();
      wet.disconnect();
      bus.disconnect();
    },
  };
}
