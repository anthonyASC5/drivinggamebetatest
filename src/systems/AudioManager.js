import * as T from 'three';
import { voices as throats } from './Voices.js';
export function audio(scene, camera, s) {
  let listener,
    throat,
    voices = [],
    index = 0,
    noise,
    motor;
  function unlock() {
    if (listener) {
      listener.context.resume();
      return;
    }
    listener = new T.AudioListener();
    camera.add(listener);
    const c = listener.context;
    c.resume();
    noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    let a = noise.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    motor = engine(c, listener.getInput(), noise);
    listener.setMasterVolume(s.volume);
    throat = throats(c);
    for (let i = 0; i < 24; i++) {
      let v = new T.PositionalAudio(listener);
      v.setRefDistance(5);
      scene.add(v);
      voices.push(v);
    }
  }
  // Built while loading; it stays suspended until the first press.
  unlock();
  addEventListener('keydown', unlock);
  addEventListener('pointerdown', unlock);
  const tones = {
    'AK-47': [0.28, 1650, 0.65],
    M4: [0.17, 2800, 0.48],
    P90: [0.092, 3700, 0.35],
    LMG: [0.42, 1050, 0.77],
    Sniper: [0.94, 1260, 0.91],
    shotgun: [0.62, 1500, 1.05],
    Akimbo: [0.32, 2520, 0.73],
    Katana: [0.22, 850, 0.27],
    shot: [0.23, 1750, 0.56],
    eagle: [0.76, 1850, 0.94],
    pop: [0.14, 580, 0.29],
    stomp: [0.9, 150, 1.2],
    splash: [0.6, 1400, 0.3],
    parrot: [0.38, 1820, 0.1],
    'Gravity-9': [0.5, 240, 0.7],
    click: [0.045, 3900, 0.1],
    reload: [0.23, 2200, 0.16],
    step: [0.12, 420, 0.3],
    run: [0.13, 560, 0.46],
    pad: [0.13, 210, 0.36],
    padRun: [0.14, 270, 0.55],
    tap_: [0.07, 1900, 0.2],
    tapRun: [0.075, 2300, 0.32],
    grass: [0.16, 900, 0.17],
    grassRun: [0.17, 1250, 0.27],
    shuffle: [0.22, 520, 0.16],
    swing: [0.17, 1150, 0.2],
    punch: [0.13, 330, 0.72],
    slice: [0.12, 2700, 0.42],
    crack: [0.16, 720, 0.9],
    vest: [0.1, 980, 0.5],
    launch: [0.3, 420, 0.95],
    boom: [1.7, 210, 2.2],
    rung: [0.09, 1500, 0.09],
    door: [0.36, 270, 0.28],
    impact: [0.25, 230, 0.47],
    rain: [3, 2400, 0.024],
    thunder: [2.7, 115, 0.8],
    siren: [4, 640, 0.09],
  };
  // Loudness and reach of each voice, in the metres of the audio panner.
  const vocal = { rasp: [0.85, 2.4], snarl: [0.8, 4], scream: [0.55, 5], roar: [1.5, 14], gnaw: [0.7, 2.4] };
  function speak(name, p, rate = 0.86 + Math.random() * 0.3) {
    const v = voices[index++ % voices.length],
      [vol, near] = vocal[name],
      takes = throat[name];
    if (v.isPlaying) v.stop();
    if (!v.hasPlaybackControl) v.disconnect();
    v.hasPlaybackControl = true;
    v.position.copy(p);
    v.position.y += 1.5;
    v.setFilters([]);
    v.setRefDistance(near);
    v.duration = undefined;
    v.setBuffer(takes[Math.floor(Math.random() * takes.length)]);
    v.playbackRate = rate;
    v.gain.gain.cancelScheduledValues(0);
    v.gain.gain.setValueAtTime(vol, listener.context.currentTime);
    v.play();
  }
  function sound(name, p, rate) {
    if (!listener) return;
    // Older cues share the throat model too.
    if (name === 'growl') name = 'snarl';
    if (vocal[name]) return speak(name, p, rate);
    const v = voices[index++ % voices.length],
      c = listener.context,
      t = c.currentTime,
      [len, hz, vol] = tones[name];
    if (v.isPlaying) v.stop();
    v.setRefDistance(5);
    v.playbackRate = rate || 1;
    v.position.copy(p);
    let filter = c.createBiquadFilter();
    filter.frequency.value = hz;
    v.setFilter(filter);
    if (name === 'eagle') {
      filter.frequency.exponentialRampToValueAtTime(220, t + 0.35);
      const boom = c.createOscillator(),
        bass = c.createGain();
      boom.frequency.setValueAtTime(96, t);
      boom.frequency.exponentialRampToValueAtTime(32, t + 0.34);
      bass.gain.setValueAtTime(0.62, t);
      bass.gain.exponentialRampToValueAtTime(0.001, t + 0.43);
      boom.connect(bass).connect(listener.getInput());
      boom.start();
      boom.stop(t + 0.45);
    }
    if (name === 'parrot' || name === 'siren') {
      const tone = c.createOscillator();
      tone.type = name === 'siren' ? 'sine' : 'sawtooth';
      tone.frequency.value = hz;
      for (let i = 1; i <= 6; i++)
        tone.frequency.linearRampToValueAtTime(hz * (i % 2 ? 1.48 : 0.72), t + (len * i) / 6);
      v.disconnect();
      v.setNodeSource(tone);
      tone.start();
      tone.stop(t + len);
    } else {
      if (!v.hasPlaybackControl) v.disconnect();
      v.hasPlaybackControl = true;
      v.setBuffer(noise);
      v.duration = len;
      v.play();
    }
    const g = v.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(vol, t);
    g.exponentialRampToValueAtTime(0.0001, t + len);
  }
  // Non-positional cues for the opening: heartbeat, ringing ears, glass, starter.
  sound.cue = (name) => {
    if (!listener) return;
    const c = listener.context,
      t = c.currentTime,
      out = listener.getInput();
    function tone(type, from, to, vol, at, len) {
      const o = c.createOscillator(),
        v = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, t + at);
      o.frequency.exponentialRampToValueAtTime(to, t + at + len);
      v.gain.setValueAtTime(0.0001, t + at);
      v.gain.exponentialRampToValueAtTime(vol, t + at + Math.min(0.02, len * 0.2));
      v.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
      o.connect(v).connect(out);
      o.start(t + at);
      o.stop(t + at + len);
    }
    function hiss(type, hz, q, vol, at, len, attack = 0.004) {
      const n = c.createBufferSource(),
        f = c.createBiquadFilter(),
        v = c.createGain();
      n.buffer = noise;
      f.type = type;
      f.frequency.value = hz;
      f.Q.value = q;
      v.gain.setValueAtTime(0.0001, t + at);
      v.gain.exponentialRampToValueAtTime(vol, t + at + attack);
      v.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
      n.connect(f).connect(v).connect(out);
      n.start(t + at, Math.random() * 1.5, len);
    }
    // The gravity gun: a rising throat of sound, then the drop.
    if (name === 'well') {
      tone('sine', 46, 190, 0.5, 0, 1.3);
      tone('sawtooth', 70, 420, 0.035, 0, 1.3);
      for (let i = 0; i < 7; i++) tone('sine', 700 + i * 190, 900 + i * 260, 0.022, i * 0.16, 0.22);
    }
    if (name === 'launch9') {
      tone('sine', 210, 30, 0.8, 0, 0.6);
      hiss('lowpass', 900, 0.7, 0.6, 0, 0.45);
    }
    if (name === 'jackpot') for (let i = 0; i < 26; i++) tone('sine', 900 * 2 ** ([0, 4, 7, 12][i % 4] / 12 + Math.floor(i / 8) * 0.5), 890, 0.07, i * 0.07, 0.3);
    if (name === 'chute') {
      hiss('bandpass', 420, 0.8, 0.5, 0, 0.5, 0.05);
      hiss('lowpass', 900, 0.7, 0.2, 0.3, 1.6, 0.3);
    }
    // One tick confirms a kill, two a headshot.
    if (name === 'kill' || name === 'headshot')
      for (const at of name === 'kill' ? [0] : [0, 0.085]) {
        tone('triangle', at ? 2500 : 1900, at ? 2100 : 1300, 0.2, at, 0.07);
        hiss('highpass', 5200, 0.8, 0.09, at, 0.03);
      }
    if (name === 'shutter') {
      for (let i = 0; i < 22; i++) hiss('bandpass', 700 + Math.random() * 900, 4, 0.13, i * 0.085, 0.07);
      tone('sawtooth', 84, 58, 0.045, 0, 1.9);
    }
    if (name === 'latch') {
      tone('sine', 96, 36, 0.7, 0, 0.35);
      hiss('lowpass', 620, 0.8, 0.8, 0, 0.22);
      hiss('bandpass', 2700, 6, 0.14, 0.03, 0.24);
    }
    if (name === 'wrench') for (let i = 0; i < 3; i++) hiss('bandpass', 2600 + i * 300, 12, 0.3, i * 0.055, 0.035);
    if (name === 'toll') {
      for (const [k, v] of [[1, 0.32], [2.01, 0.2], [2.76, 0.16], [5.4, 0.06]]) tone('sine', 98 * k, 97 * k, v, 0, 4.4 / k ** 0.4);
    }
    if (name === 'dread') {
      tone('sawtooth', 41, 39, 0.12, 0, 5);
      tone('sine', 55, 27, 0.5, 0, 4.4);
      hiss('lowpass', 260, 1, 0.3, 0, 4.6, 2.4);
    }
    if (name === 'felled') for (const [i, hz] of [196, 233, 294, 392].entries()) tone('sine', hz, hz * 0.995, 0.13, i * 0.13, 4);
    if (name === 'heart') for (const at of [0, 0.27]) tone('sine', 62, 34, at ? 0.38 : 0.55, at, 0.2);
    if (name === 'ring') tone('sine', 3350, 3180, 0.05, 0, 4.2);
    if (name === 'breath') {
      hiss('bandpass', 950, 0.8, 0.055, 0, 0.9, 0.45);
      hiss('bandpass', 620, 0.8, 0.07, 1.05, 1.2, 0.3);
    }
    if (name === 'radio')
      for (let i = 0; i < 9; i++) hiss('bandpass', 1500 + Math.random() * 1700, 5, 0.03 + Math.random() * 0.05, i * 0.19, 0.06 + Math.random() * 0.17);
    if (name === 'thud' || name === 'slam') {
      const loud = name === 'slam' ? 1 : 0.55;
      tone('sine', 128, 40, 0.8 * loud, 0, 0.24);
      hiss('lowpass', 420, 0.6, 0.85 * loud, 0, 0.17);
      hiss('bandpass', 2300, 3, 0.16 * loud, 0, 0.09);
    }
    if (name === 'crack' || name === 'glass') {
      const n = name === 'glass' ? 46 : 5;
      for (let i = 0; i < n; i++) hiss('bandpass', 3200 + Math.random() * 6500, 9, 0.12 + Math.random() * 0.25, (i / n) ** 2 * (n > 9 ? 0.95 : 0.09), 0.03 + Math.random() * 0.07);
      if (n > 9) hiss('highpass', 2600, 0.7, 0.55, 0, 0.32);
    }
    // Handling noises for reloads, inspections and hands on things.
    if (name === 'magOut') {
      hiss('bandpass', 2400, 5, 0.3, 0, 0.04);
      hiss('bandpass', 1500, 3, 0.16, 0.05, 0.11);
    }
    if (name === 'magIn') {
      hiss('bandpass', 1700, 4, 0.36, 0, 0.05);
      tone('triangle', 240, 120, 0.2, 0.01, 0.06);
      hiss('bandpass', 3100, 9, 0.2, 0.05, 0.03);
    }
    if (name === 'rack') {
      hiss('bandpass', 2100, 4, 0.34, 0, 0.07);
      hiss('bandpass', 2900, 6, 0.42, 0.12, 0.05);
      tone('triangle', 310, 160, 0.13, 0.12, 0.05);
    }
    if (name === 'tap') {
      hiss('bandpass', 1300, 2, 0.24, 0, 0.045);
      tone('sine', 190, 90, 0.2, 0, 0.06);
    }
    if (name === 'bang') {
      hiss('bandpass', 1900, 7, 0.5, 0, 0.07);
      for (const [hz, v] of [[620, 0.16], [1510, 0.09], [2740, 0.05]]) tone('sine', hz, hz * 0.985, v, 0, 0.28);
    }
    if (name === 'whoosh') hiss('bandpass', 760, 1.4, 0.2, 0, 0.24, 0.09);
    if (name === 'cloth') hiss('bandpass', 1050, 0.7, 0.13, 0, 0.26, 0.07);
    if (name === 'hiss') hiss('highpass', 3800, 0.7, 0.12, 0, 0.7, 0.05);
    if (name === 'pump') for (const at of [0.22, 0.46]) hiss('bandpass', at > 0.3 ? 1500 : 950, 4, 0.36, at, 0.07);
    if (name === 'chime') for (const [i, hz] of [880, 698, 587].entries()) tone('sine', hz, hz * 0.998, 0.12, i * 0.2, 0.7);
    if (name === 'tick') tone('square', 1050, 1040, 0.05, 0, 0.07);
    if (name === 'drag') {
      hiss('bandpass', 620, 2.4, 0.5, 0.1, 1.2, 0.2);
      hiss('bandpass', 1900, 7, 0.16, 0.25, 0.9, 0.2);
    }
    if (name === 'edge') tone('sine', 3900, 4600, 0.035, 0, 0.32);
    if (name === 'brass') for (let i = 0; i < 6; i++) tone('sine', 2700 + Math.random() * 1900, 2500, 0.05, 0.18 + i * 0.05 + Math.random() * 0.04, 0.09);
    if (name === 'creak') {
      for (let i = 0; i < 7; i++) tone('sawtooth', 230 + i * 26 + Math.random() * 30, 190 + i * 22, 0.018, i * 0.075, 0.08);
      hiss('lowpass', 500, 1, 0.2, 0.5, 0.12);
    }
    if (name === 'keys') for (let i = 0; i < 9; i++) tone('sine', 3400 + Math.random() * 2600, 3300, 0.045, i * 0.05 + Math.random() * 0.03, 0.08);
    if (name === 'locked') for (const at of [0, 0.16]) hiss('bandpass', 1500, 6, 0.3, at, 0.05);
    if (name === 'crank') {
      for (let i = 0; i < 5; i++) {
        hiss('lowpass', 520, 2, 0.3, i * 0.115, 0.1);
        tone('sawtooth', 74, 56, 0.09, i * 0.115, 0.1);
      }
      hiss('lowpass', 300, 1, 0.5, 0.6, 0.6, 0.06);
    }
  };
  // The supermarket's intercom, in whatever voice the browser has.
  sound.speak = (text) => {
    if (!listener || !window.speechSynthesis || !s.volume) return;
    speechSynthesis.cancel();
    speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(text), { rate: 0.82, pitch: 0.75, volume: Math.min(1, s.volume) }));
  };
  // A single struck note, for the music box.
  sound.note = (hz, volume = 0.13, length = 1.6) => {
    if (!listener) return;
    const c = listener.context, t = c.currentTime;
    for (const [k, v] of [[1, 1], [3.01, 0.3], [6.2, 0.1]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = hz * k * 2;
      g.gain.setValueAtTime(volume * v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length / k);
      o.connect(g).connect(listener.getInput());
      o.start(t);
      o.stop(t + length / k);
    }
  };
  // Rotor blades: chopped noise whose loudness follows the aircraft.
  sound.rotor = () => {
    if (!listener) return { set() {}, stop() {} };
    const c = listener.context, n = c.createBufferSource(), f = c.createBiquadFilter(), chop = c.createGain(), lfo = c.createOscillator(), depth = c.createGain(), out = c.createGain();
    n.buffer = noise;
    n.loop = true;
    f.type = 'lowpass';
    f.frequency.value = 380;
    lfo.type = 'sawtooth';
    lfo.frequency.value = 11.5;
    depth.gain.value = 0.55;
    chop.gain.value = 0.5;
    out.gain.value = 0;
    lfo.connect(depth).connect(chop.gain);
    n.connect(f).connect(chop).connect(out).connect(listener.getInput());
    n.start();
    lfo.start();
    return {
      set(level, tone = 380) {
        out.gain.setTargetAtTime(level, c.currentTime, 0.12);
        f.frequency.setTargetAtTime(tone, c.currentTime, 0.12);
      },
      stop() {
        out.gain.setTargetAtTime(0, c.currentTime, 0.5);
        n.stop(c.currentTime + 2.5);
        lfo.stop(c.currentTime + 2.5);
      },
    };
  };
  Object.defineProperties(sound, {
    context: { get: () => listener?.context },
    out: { get: () => listener?.getInput() },
    noise: { get: () => noise },
    // After the volume control, for effects that hear everything.
    master: { get: () => listener?.gain },
  });
  sound.engine = (state, active) => motor?.(state, active);
  sound.volume = (v) => listener?.setMasterVolume(v);
  return sound;
}

// A continuous motor with two detuned banks, firing harmonics and filtered tire noise.
function engine(c, out, noise) {
  const motor = c.createGain(),
    tires = c.createGain(),
    filter = c.createBiquadFilter();
  motor.gain.value = tires.gain.value = 0;
  motor.connect(out);
  tires.connect(out);
  const road = c.createBufferSource();
  road.buffer = noise;
  road.loop = true;
  filter.type = 'bandpass';
  road.connect(filter).connect(tires);
  road.start();
  const banks = [1, 2, 5, 5.04, 10].map((ratio, i) => {
    const osc = c.createOscillator(),
      level = c.createGain();
    level.gain.value = [0.46, 0.33, 0.5, 0.22, 0.14][i];
    osc.type = i < 2 ? 'triangle' : 'sine';
    osc.connect(level).connect(motor);
    osc.start();
    return { osc, ratio };
  });
  return (state, active) => {
    const speed = Math.abs(state.speed),
      t = c.currentTime;
    // The highway runs a real gearbox and says what the crank is doing.
    const rpm = state.rpm ?? 940 + Math.min(6200, (speed % 11.11) * 420 + Math.min(speed, 12) * 115) + (state.gas ? 660 : 0);
    for (const { osc, ratio } of banks) osc.frequency.setTargetAtTime((rpm * (ratio >= 5 ? ratio * state.engineHarmonic / 5 : ratio)) / 60, t, 0.086);
    motor.gain.setTargetAtTime(active ? (state.gas ? 0.125 : 0.051) : 0, t, 0.07);
    const skid = (state.brake || Math.abs(state.slip) > 3) && speed > 6;
    filter.frequency.setTargetAtTime(skid ? 1650 : 480 + speed * 8, t, 0.04);
    tires.gain.setTargetAtTime(active ? Math.min(0.095, speed * 0.0024) + (skid ? 0.093 : 0) : 0, t, 0.07);
  };
}
