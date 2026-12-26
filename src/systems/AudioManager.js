import * as T from 'three';
export function audio(scene, camera) {
  let listener,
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
    for (let i = 0; i < 24; i++) {
      let v = new T.PositionalAudio(listener);
      v.setRefDistance(5);
      scene.add(v);
      voices.push(v);
    }
  }
  addEventListener('keydown', unlock);
  addEventListener('pointerdown', unlock);
  const tones = {
    shot: [0.23, 1750, 0.56],
    eagle: [0.66, 3300, 0.94],
    pop: [0.14, 580, 0.29],
    scream: [0.87, 550, 0.13],
    click: [0.045, 3900, 0.1],
    reload: [0.23, 2200, 0.16],
    step: [0.105, 370, 0.15],
    door: [0.36, 270, 0.28],
    impact: [0.25, 230, 0.47],
    growl: [1, 95, 0.09],
    rain: [3, 2400, 0.024],
    thunder: [2.7, 115, 0.8],
    siren: [4, 640, 0.09],
  };
  function sound(name, p) {
    if (!listener) return;
    const v = voices[index++ % voices.length],
      c = listener.context,
      t = c.currentTime,
      [len, hz, vol] = tones[name];
    if (v.isPlaying) v.stop();
    v.position.copy(p);
    let filter = c.createBiquadFilter();
    filter.frequency.value = hz;
    v.setFilter(filter);
    if (name === 'eagle') {
      filter.frequency.exponentialRampToValueAtTime(220, t + 0.35);
      const boom = c.createOscillator(),
        bass = c.createGain();
      boom.frequency.setValueAtTime(145, t);
      boom.frequency.exponentialRampToValueAtTime(41, t + 0.28);
      bass.gain.setValueAtTime(0.62, t);
      bass.gain.exponentialRampToValueAtTime(0.001, t + 0.43);
      boom.connect(bass).connect(listener.getInput());
      boom.start();
      boom.stop(t + 0.45);
    }
    if (name === 'siren' || name === 'growl' || name === 'scream') {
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
  sound.engine = (state, active) => motor?.(state, active);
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
    const rpm =
      940 + Math.min(6200, (speed % 11.11) * 420 + Math.min(speed, 12) * 115) + (state.gas ? 660 : 0);
    for (const { osc, ratio } of banks) osc.frequency.setTargetAtTime((rpm * ratio) / 60, t, 0.086);
    motor.gain.setTargetAtTime(active ? (state.gas ? 0.125 : 0.051) : 0, t, 0.07);
    const skid = state.brake && speed > 6;
    filter.frequency.setTargetAtTime(skid ? 1650 : 480 + speed * 8, t, 0.04);
    tires.gain.setTargetAtTime(active ? Math.min(0.095, speed * 0.0024) + (skid ? 0.093 : 0) : 0, t, 0.07);
  };
}
