// Throat sounds rendered once into buffers. A creaky glottal pulse train and
// breath noise drive a bank of formant resonators, like a tiny vocal tract.
const rand = (a, b) => a + Math.random() * (b - a);
function throat(c, { length, pitch, fry, breath, formants, shape, drive = 1, wobble = 5 }) {
  const rate = c.sampleRate,
    n = Math.floor(length * rate),
    buffer = c.createBuffer(1, n, rate),
    out = buffer.getChannelData(0);
  const bank = formants.map(([hz, q, gain]) => ({ hz, q, gain, x1: 0, x2: 0, y1: 0, y2: 0 }));
  let phase = 0,
    period = 1,
    pulse = 0,
    crackle = 1,
    drift = rand(0, 9),
    peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n,
      env = shape(t);
    // Vocal fry: every cycle has its own length and strength.
    phase += (pitch(t) * period) / rate;
    if (phase >= 1) {
      phase -= 1;
      period = 1 + (Math.random() - 0.5) * fry;
      crackle = Math.random() < fry * 0.35 ? rand(0.05, 0.4) : rand(0.6, 1.2);
      pulse = 1;
    }
    pulse *= Math.exp(-900 / rate);
    const buzz = (pulse * crackle - 0.16) * 1.3,
      air = (Math.random() * 2 - 1) * breath * (0.22 + pulse * 1.15);
    const source = buzz + air;
    let sum = source * 0.05;
    for (const f of bank) {
      if (i % 64 === 0) {
        const hz = f.hz * (1 + 0.13 * Math.sin((i / rate) * wobble + drift + f.hz)),
          w = (2 * Math.PI * hz) / rate,
          a = Math.sin(w) / (2 * f.q);
        f.b0 = a / (1 + a);
        f.a1 = (-2 * Math.cos(w)) / (1 + a);
        f.a2 = (1 - a) / (1 + a);
      }
      const y = f.b0 * source - f.b0 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2;
      f.x2 = f.x1;
      f.x1 = source;
      f.y2 = f.y1;
      f.y1 = y;
      sum += y * f.gain;
    }
    out[i] = Math.tanh(sum * drive * 3) * env;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] *= 0.9 / (peak || 1);
  return buffer;
}
const swell = (rise, fall) => (t) => Math.min(1, t / rise) * Math.min(1, (1 - t) / fall);
export function voices(c) {
  const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));
  return {
    // Close, wet, dragging breaths.
    rasp: many(7, (i) => {
      const low = rand(34, 58), bend = rand(-0.35, 0.4);
      return throat(c, {
        length: rand(0.9, 2.1), pitch: (t) => low * (1 + bend * t + 0.14 * Math.sin(t * 17)), fry: rand(0.7, 1.15), breath: rand(0.75, 1.3), drive: rand(1.1, 1.9),
        formants: [[rand(380, 560), 5, 1], [rand(950, 1350), 7, 0.75], [rand(2300, 2900), 6, 0.5], [3900, 4, 0.2]],
        shape: i % 2 ? (t) => swell(0.16, 0.4)(t) * (0.55 + 0.45 * Math.abs(Math.sin(t * 11))) : swell(0.28, 0.45),
      });
    }),
    // A hunting snarl for the moment one of them notices you.
    snarl: many(4, () => {
      const low = rand(62, 92);
      return throat(c, { length: rand(0.7, 1.2), pitch: (t) => low * (1.25 - 0.55 * t), fry: 0.6, breath: 0.8, drive: 2.6, formants: [[rand(520, 700), 5, 1], [rand(1200, 1600), 7, 0.9], [2700, 6, 0.5]], shape: swell(0.07, 0.5) });
    }),
    scream: many(3, () => {
      const high = rand(330, 460);
      return throat(c, { length: rand(1, 1.5), pitch: (t) => high * (0.8 + 0.5 * Math.sin(Math.min(1, t * 1.6) * 2.2) + 0.04 * Math.sin(t * 120)), fry: 0.34, breath: 1.2, drive: 2.4, formants: [[950, 5, 1], [1900, 8, 1], [3300, 7, 0.7]], shape: swell(0.06, 0.4), wobble: 14 });
    }),
    roar: many(2, (i) => throat(c, { length: 3.4, pitch: (t) => (i ? 46 : 38) * (0.8 + 0.75 * Math.sin(Math.min(1, t * 1.25) * 2.6)), fry: 0.5, breath: 1.1, drive: 3.4, formants: [[190, 3, 1.2], [430, 4, 1], [880, 6, 0.7], [2100, 5, 0.35]], shape: swell(0.12, 0.42), wobble: 7 })),
    gnaw: many(3, () => throat(c, { length: rand(0.5, 0.9), pitch: (t) => 24 + 16 * Math.sin(t * 21), fry: 1.4, breath: 1.5, drive: 1.2, formants: [[300, 3, 1], [1500, 9, 0.8], [2900, 9, 0.5]], shape: (t) => swell(0.05, 0.3)(t) * Math.pow(Math.abs(Math.sin(t * 13)), 0.6) })),
  };
}
