// The beat behind the mixing console. A file named in assets/music/playlist.json
// is played if there is one; otherwise this eight-bar loop is rendered here.
const BPM = 142;
export const beatLength = (60 / BPM) * 4;
export function beat(sound) {
  let buffer = null, source = null, gain = null, analyser = null, started = 0, bins = null, own = false;
  async function load(c) {
    if (buffer) return buffer;
    try {
      const list = await (await fetch('assets/music/playlist.json')).json();
      if (list.console) {
        buffer = await c.decodeAudioData(await (await fetch('assets/music/' + list.console)).arrayBuffer());
        own = true;
        return buffer;
      }
    } catch (e) {
      console.info('Using the built-in beat · ' + e.message);
    }
    return (buffer = await render(c.sampleRate));
  }
  return {
    load: () => sound.context && load(sound.context),
    async play() {
      const c = sound.context;
      if (!c || source) return;
      const loop = c.createBufferSource();
      source = loop;
      loop.buffer = await load(c);
      if (source !== loop) return;
      loop.loop = true;
      gain = c.createGain();
      gain.gain.value = 0.62;
      analyser = c.createAnalyser();
      analyser.fftSize = 64;
      bins = new Uint8Array(analyser.frequencyBinCount);
      loop.connect(gain).connect(analyser).connect(sound.out);
      loop.start();
      started = c.currentTime;
    },
    stop(fade = 1.2) {
      if (!source) return;
      const c = sound.context, loop = source;
      source = null;
      if (!gain) return;
      gain.gain.setTargetAtTime(0, c.currentTime, fade / 3);
      loop.stop(c.currentTime + fade);
      gain = null;
    },
    get playing() {
      return !!source;
    },
    get own() {
      return own;
    },
    // Level of the low, middle and high bands from 0 to 1, for lights and meters.
    levels(t) {
      if (analyser && source) {
        analyser.getByteFrequencyData(bins);
        const band = (a, b) => {
          let s = 0;
          for (let i = a; i < b; i++) s += bins[i];
          return s / (b - a) / 255;
        };
        return [band(0, 2), band(2, 9), band(9, 24)];
      }
      const p = (t % (beatLength / 4)) / (beatLength / 4);
      return [Math.exp(-p * 5), 0.4 + 0.2 * Math.sin(t * 3), Math.exp(-((p * 4) % 1) * 4) * 0.6];
    },
  };
}
// Dark trap: sliding 808s, a detuned bell line, rolling hats and a wide clap.
async function render(rate) {
  const bar = beatLength, length = bar * 8, step = bar / 16;
  const c = new OfflineAudioContext(2, Math.ceil(length * rate), rate);
  const master = c.createDynamicsCompressor();
  master.threshold.value = -12;
  master.ratio.value = 6;
  master.connect(c.destination);
  const noise = c.createBuffer(1, rate, rate), d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const env = (t, peak, len, attack = 0.002) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    return g;
  };
  const tone = (type, hz, t, len, peak, to, out = master, slide = 0.05) => {
    const o = c.createOscillator(), g = env(t, peak, len);
    o.type = type;
    o.frequency.setValueAtTime(hz, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + slide);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + len + 0.02);
    return o;
  };
  const hit = (t, len, peak, type, hz, q = 0.8, pan = 0) => {
    const n = c.createBufferSource(), f = c.createBiquadFilter(), p = c.createStereoPanner(), g = env(t, peak, len, 0.001);
    n.buffer = noise;
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    p.pan.value = pan;
    n.connect(f).connect(g).connect(p).connect(master);
    n.start(t, (t * 7.13) % 0.5, len + 0.01);
  };
  // A little hall for the melody.
  const wet = c.createDelay(1), back = c.createGain(), soft = c.createBiquadFilter(), lead = c.createGain();
  wet.delayTime.value = step * 3;
  back.gain.value = 0.38;
  soft.type = 'lowpass';
  soft.frequency.value = 2100;
  lead.connect(master);
  lead.connect(wet).connect(soft).connect(back).connect(wet);
  soft.connect(master);
  const crush = c.createWaveShaper(), curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) curve[i] = Math.tanh(((i / 511.5) - 1) * 2.4);
  crush.curve = curve;
  crush.connect(master);
  const note = (n) => 440 * 2 ** ((n - 69) / 12), roots = [37, 37, 33, 32, 37, 37, 40, 32];
  const line = [[0, 73], [3, 76], [6, 80], [8, 79], [11, 76], [14, 72]], reply = [[0, 73], [2, 72], [4, 73], [7, 68], [10, 69], [12, 68]];
  for (let b = 0; b < 8; b++) {
    const t = b * bar, r = roots[b];
    for (const s of b % 2 ? [0, 5, 10, 13] : [0, 7, 10]) {
      tone('sine', 150, t + s * step, 0.22, 0.9, 42);
      tone('sine', note(r), t + s * step, step * (s ? 3.2 : 5.4), 0.62, s === 10 ? note(r + (b % 4 === 3 ? 7 : -5)) : 0, crush, step * 2);
    }
    for (const s of [8]) {
      for (const k of [0, 0.012, 0.024]) hit(t + s * step + k, k > 0.02 ? 0.24 : 0.03, 0.42, 'bandpass', 1500, 0.7, k * 12 - 0.15);
      tone('triangle', 210, t + s * step, 0.12, 0.2, 130);
    }
    for (let s = 0; s < 16; s += 2) hit(t + s * step, 0.045, s % 4 ? 0.12 : 0.18, 'highpass', 7600, 0.7, 0.2);
    // Hat rolls: triplets, then a stutter into the next bar.
    if (b % 2) for (let i = 0; i < 6; i++) hit(t + 12 * step + (i * step * 2) / 3, 0.03, 0.08 + i * 0.016, 'highpass', 8200, 0.7, -0.2 + i * 0.08);
    if (b % 4 === 3) for (let i = 0; i < 8; i++) hit(t + 14 * step + (i * step) / 4, 0.024, 0.05 + i * 0.012, 'highpass', 9000, 0.7, 0.3 - i * 0.07);
    hit(t + 14 * step, 0.2, 0.09, 'highpass', 6400, 0.7, -0.3);
    for (const [s, n] of b % 4 === 3 ? reply : line) for (const [k, v] of [[1, 0.1], [2.76, 0.034], [5.4, 0.014]]) for (const q of [-3, 3]) {
      const o = tone('sine', note(n + (b % 4 === 2 ? -4 : 0)) * k, t + s * step, 1.1 / k, v, 0, lead);
      o.detune.value = q * 2;
    }
    for (const n of [0, 3, 7]) for (const q of [-7, 7]) {
      const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.value = note(r + 24 + n);
      o.detune.value = q;
      f.type = 'lowpass';
      f.frequency.setValueAtTime(420, t);
      f.frequency.linearRampToValueAtTime(760, t + bar / 2);
      f.frequency.linearRampToValueAtTime(420, t + bar);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.02, t + 0.12);
      g.gain.setValueAtTime(0.02, t + bar - 0.1);
      g.gain.linearRampToValueAtTime(0.0001, t + bar);
      o.connect(f).connect(g).connect(master);
      o.start(t);
      o.stop(t + bar);
    }
  }
  return c.startRendering();
}
