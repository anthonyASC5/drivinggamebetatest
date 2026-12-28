import * as T from 'three';

// The shared skeleton, its clips and the flesh shader. Nothing here touches the
// page, so the title screen can use it from a worker.
// Survivors. Each pose writes every joint for one phase and may return a hip height.
const legs = (rot, spread = 0.06, bend = 0) => {
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    rot('Leg' + k, bend + s * 0.03, 0, s * spread);
    rot('Shin' + k, -0.05 - bend * 1.7);
  }
};
const ease_ = (x) => T.MathUtils.smoothstep(x, 0, 1);
const held_ = (t, a, b) => ease_((t - a) / 0.18) * (1 - ease_((t - b) / 0.18));
const people = {
  stand(rot, a) {
    const f = Math.sin(a), g = Math.sin(a * 2);
    rot('Hips', 0, 0.04 * f, 0.025 * f);
    rot('Chest', -0.02 + 0.012 * g, 0.03 * f, -0.03 * f);
    rot('Head', 0.02 * g, 0.12 * Math.sin(a + 0.6), 0.02 * f);
    legs(rot, 0.07);
    for (const [k, s] of [['L', -1], ['R', 1]]) {
      rot('Arm' + k, 0.05 + 0.03 * Math.sin(a + s), 0, s * 0.09);
      rot('Fore' + k, 0.22 + 0.03 * g);
      rot('Hand' + k, 0.05);
    }
  },
  talk(rot, a) {
    const f = Math.sin(a), g = Math.sin(a * 2 + 0.7), h = Math.sin(a * 3 + 1.9);
    rot('Hips', 0, 0.05 * f, 0.02 * f);
    rot('Chest', -0.07 + 0.03 * g, 0.08 * f, 0);
    rot('Head', 0.05 * h, 0.08 * g, 0.05 * f);
    legs(rot, 0.08);
    rot('ArmR', 0.55 + 0.22 * g, -0.1, 0.14);
    rot('ForeR', 1.05 + 0.3 * h, 0.25 * f);
    rot('HandR', 0.2 * h);
    rot('ArmL', 0.35 + 0.2 * h, 0.1, -0.12);
    rot('ForeL', 0.85 + 0.25 * g, -0.2 * f);
    rot('HandL', 0.15 * g);
  },
  // Both palms flat on the counter, weight forward.
  counter(rot, a) {
    const f = Math.sin(a);
    rot('Hips', -0.08, 0, 0.015 * f);
    rot('Chest', -0.2 + 0.015 * Math.sin(a * 2), 0.03 * f, 0);
    rot('Head', 0.16, 0.16 * f, 0.03);
    legs(rot, 0.1);
    for (const [k, s] of [['L', -1], ['R', 1]]) {
      rot('Arm' + k, 0.62, 0, s * 0.24);
      rot('Fore' + k, 0.34);
      rot('Hand' + k, 0.72);
    }
  },
  polish(rot, a) {
    const f = Math.sin(a * 2);
    rot('Hips', -0.05);
    rot('Chest', -0.24, 0.05 * f, 0);
    rot('Head', -0.2 + 0.03 * f, 0.1, 0);
    legs(rot, 0.09);
    rot('ArmL', 0.62, -0.35, -0.05);
    rot('ForeL', 1.0, -0.3);
    rot('HandL', 0.1);
    rot('ArmR', 0.66 + 0.1 * f, 0.4 + 0.12 * f, 0.05);
    rot('ForeR', 0.92 - 0.16 * f, 0.4);
    rot('HandR', 0.2);
  },
  // Reaches out with one hand, waits for you to take it, and withdraws.
  offer(rot, a, t) {
    const k = held_(t, 0.04, 0.72);
    rot('Hips', -0.06 * k, 0.1 * k, 0);
    rot('Chest', -0.05 - 0.16 * k, 0.18 * k, 0);
    rot('Head', 0.08 * k, -0.1 * k, 0.05 * k);
    legs(rot, 0.08);
    rot('ArmR', 0.1 + 1.12 * k, -0.12 * k, 0.1);
    rot('ForeR', 0.3 + 0.28 * k);
    rot('HandR', 0.2 * k, 0, 0.9 * k);
    rot('ArmL', 0.08, 0, -0.1);
    rot('ForeL', 0.3);
    rot('HandL');
  },
  // Palms together, a slow bow from the hips, then the blade is presented.
  bow(rot, a, t) {
    const k = held_(t, 0.04, 0.5), give = held_(t, 0.56, 0.88), up = Math.max(k, give);
    rot('Hips', -0.32 * k - 0.08 * give);
    rot('Chest', -0.34 * k - 0.1 * give);
    rot('Head', -0.24 * k + 0.05 * give);
    legs(rot, 0.05, 0.03 * k);
    for (const [n, s] of [['L', -1], ['R', 1]]) {
      rot('Arm' + n, 0.1 + 0.62 * k + 0.98 * give, s * (0.5 * k + 0.12 * give), s * 0.05);
      rot('Fore' + n, 0.25 + 1.42 * k + 0.42 * give, s * 0.5 * k);
      rot('Hand' + n, 0.35 * k - 0.9 * give * up);
    }
  },
  // Slumped against the bed with a hand clamped over the wound.
  wounded(rot, a) {
    const f = Math.sin(a), g = Math.sin(a * 2);
    rot('Hips', 0.2, 0, 0.03);
    rot('Chest', -0.02 + 0.05 * f, 0.05, 0.05);
    rot('Head', 0.12 + 0.05 * f, 0.1, 0.12 + 0.03 * g);
    rot('LegL', 1.5, 0, -0.18);
    rot('ShinL', -0.35);
    rot('LegR', 1.92, 0, 0.14);
    rot('ShinR', -1.35);
    rot('ArmL', 0.42 + 0.02 * f, -0.5, -0.05);
    rot('ForeL', 1.3, -0.75);
    rot('HandL', 0.1);
    rot('ArmR', 0.5, 0, 0.25);
    rot('ForeR', 0.5 + 0.03 * g);
    rot('HandR', 0.3);
    return 0.13 + 0.004 * f;
  },
  handover(rot, a, t) {
    const k = held_(t, 0.1, 0.74), shake = Math.sin(t * 60) * 0.012 * k;
    rot('Hips', 0.2 - 0.1 * k, 0, 0.03);
    rot('Chest', -0.02 - 0.26 * k, 0.2 * k, 0.05);
    rot('Head', 0.12 + 0.12 * k, -0.08 * k, 0.1);
    rot('LegL', 1.5 + 0.1 * k, 0, -0.18);
    rot('ShinL', -0.35);
    rot('LegR', 1.92 + 0.1 * k, 0, 0.14);
    rot('ShinR', -1.35);
    rot('ArmL', 0.42, -0.5, -0.05);
    rot('ForeL', 1.3, -0.75);
    rot('HandL', 0.1);
    rot('ArmR', 0.5 + 1.05 * k + shake, -0.1 * k, 0.25 - 0.15 * k);
    rot('ForeR', 0.5 - 0.2 * k + shake);
    rot('HandR', 0.3 - 0.2 * k, 0, 0.9 * k);
    return 0.13;
  },
  // A desperate sprint with a glance over the shoulder.
  flee(rot, a) {
    const f = Math.sin(a);
    rot('Hips', -0.12, 0.1 * f, 0.05 * f);
    rot('Chest', -0.26, -0.2 * f, 0.03 * f);
    rot('Head', 0.18, 0.1 * f, 0);
    for (const [k, s] of [['L', -1], ['R', 1]]) {
      const swing = s * f;
      rot('Leg' + k, 0.12 + 0.95 * swing, 0, s * 0.03);
      rot('Shin' + k, -0.25 - 1.35 * Math.max(0, -s * Math.cos(a)));
      rot('Arm' + k, -0.95 * swing + 0.15, 0, s * 0.16);
      rot('Fore' + k, 1.45 + 0.2 * swing);
      rot('Hand' + k, 0.1);
    }
    return 0.93 + 0.035 * Math.abs(Math.cos(a));
  },
  // Hands on knees, then an arm flung back towards what is chasing her.
  plead(rot, a, t) {
    const f = Math.sin(a * 2), g = Math.sin(a);
    rot('Hips', -0.16, 0.12 * g, 0);
    rot('Chest', -0.3 + 0.07 * f, 0.14 * g, 0.03);
    rot('Head', 0.4 + 0.05 * f, -0.15 * g, 0.05 * g);
    legs(rot, 0.1, 0.12);
    rot('ArmL', 0.95 + 0.12 * f, 0.12, -0.12);
    rot('ForeL', 0.8 + 0.2 * g);
    rot('HandL', -0.2);
    rot('ArmR', 1.0 - 0.12 * f, -0.12, 0.12);
    rot('ForeR', 0.75 - 0.25 * g);
    rot('HandR', -0.2);
    return 0.9;
  },
  cower(rot, a) {
    const f = Math.sin(a * 4) * 0.02;
    rot('Hips', -0.3);
    rot('Chest', -0.6 + f);
    rot('Head', -0.3, f * 3);
    for (const [k, s] of [['L', -1], ['R', 1]]) {
      rot('Leg' + k, 1.75, 0, s * 0.08);
      rot('Shin' + k, -2.15);
      rot('Arm' + k, 1.9 + f, 0, s * 0.02);
      rot('Fore' + k, 1.5, s * 0.5);
      rot('Hand' + k, 0.4);
    }
    return 0.46;
  },
};
const clips = new Map();
// How each kind of infected carries itself, on top of the shared gaits.
const gaits = {
  slow: { lean: 0.02, head: 0.24, arm: -0.1, sway: 1.2 },
  medium: { lean: -0.06, head: 0.12, arm: 0.1, sway: 1 },
  fast: { lean: -0.34, head: 0.05, arm: 0.35, sway: 0.7, pump: 1 },
  police: { lean: 0.08, head: -0.16, arm: -0.35, sway: 1.5 },
  green: { lean: 0.16, head: 0.1, arm: -0.2, sway: 2.2, wide: 0.12 },
  scary: { lean: -0.62, head: 0.5, arm: 0.2, sway: 0.8, low: 0.13, pump: 0.6 },
  woman: { lean: -0.12, head: 0.46, arm: 0.42, sway: 1.7 },
};
export function clip(name, z) {
  const id = name + z,
    gait = gaits[z] || gaits.medium;
  if (clips.has(id)) return clips.get(id);
  const tracks = {},
    times = [],
    duration =
      {
        death: 1,
        fall: 0.74,
        attack: 0.74,
        menace: 3.3,
        lean: 4.6,
        drag: 2.3,
        feast: 1.15,
        loom: 3.6,
        reload: 1.7,
        fire: 0.105,
        hit: 0.32,
        jump: 0.7,
        stand: 5.2, talk: 3.4, counter: 4.6, polish: 2.6, offer: 2.4, bow: 3.2, wounded: 3.8, handover: 3.2, plead: 1.9, flee: 0.5, cower: 2.2, lunge: 0.9, bash: 0.62, claw: 0.86, nod: 1.4, watch: 6, turnback: 3, climb: 0.9,
        run: 0.61,
        sprint: 0.48,
      }[name] || 0.93;
  for (let i = 0; i <= 16; i++) {
    const t = i / 16,
      a = t * 6.283,
      f = Math.sin(a),
      pulse = Math.sin(t * Math.PI),
      down = /death|fall/.test(name) ? t : 0;
    times.push(t * duration);
    const rot = (b, x = 0, y = 0, r = 0) => {
      (tracks[b] ??= []).push(...new T.Quaternion().setFromEuler(new T.Euler(x, y, r)).toArray());
    };
    const stride =
      { walk: 0.48, run: 0.74, sprint: 0.88, back: -0.44, left: 0.35, right: 0.35, wander: 0.37 }[name] || 0;
    const person = people[name];
    if (person) {
      const height = person(rot, a, t, pulse) ?? 0.94;
      (tracks.height ??= []).push(0, height, 0);
      continue;
    }
    if (name === 'claw' || name === 'bash' || name === 'lunge') {
      // Three different strikes: a raking claw, a two-handed hammer, a dive.
      const wind = Math.sin(Math.min(1, t / 0.42) * 1.571), hit = t < 0.42 ? 0 : Math.sin(((t - 0.42) / 0.58) * Math.PI);
      const both = name !== 'claw', dive = name === 'lunge' ? 1 : 0;
      rot('Hips', -0.1 - 0.34 * hit * dive, both ? 0 : 0.35 * wind - 0.75 * hit, 0);
      rot('Chest', gait.lean * 0.5 + 0.22 * wind - 0.75 * hit, both ? 0 : 0.25 * wind - 0.5 * hit, 0);
      rot('Head', 0.3 + 0.25 * hit, 0, gait.head * 0.5);
      for (const [k, side] of [['L', -1], ['R', 1]]) {
        const on = both || side > 0;
        rot('Arm' + k, on ? 1.0 + 1.5 * wind * (1 - hit) + (both ? 0.35 : 0.1) * hit : 0.7, on && !both ? -0.7 * hit : 0, side * (on ? 0.35 - 0.3 * hit : 0.2));
        rot('Fore' + k, on ? 0.95 * wind - 0.7 * hit : 0.5);
        rot('Hand' + k, on ? -0.4 * wind + 0.5 * hit : 0);
        rot('Leg' + k, side * 0.3 * (0.4 + hit), 0, side * 0.1);
        rot('Shin' + k, -0.2 - 0.25 * hit);
      }
      (tracks.height ??= []).push(0, 0.92 - 0.07 * hit - (gait.low || 0), 0);
      continue;
    }
    if (name === 'menace') {
      rot('Hips', 0.04, 0, 0.01 * f);
      rot('Chest', -0.32 + 0.049 * f, 0.16, 0.08);
      rot('Head', 0.04 + 0.066 * f, -0.16 + 0.09 * Math.sin(a * 2), 0.21 + 0.12 * f);
      for (const k of ['L', 'R']) {
        const left = k === 'L';
        rot('Leg' + k, left ? 0.17 : -0.16, 0, left ? -0.16 : 0.1);
        rot('Shin' + k, -0.14);
        rot('Arm' + k, left ? 1.73 + 0.14 * f : 0.68 - 0.09 * f, 0, left ? -0.24 : 0.38);
        rot('Fore' + k, left ? 0.45 + 0.15 * f : 0.42, 0, left ? 0.22 : -0.2);
      }
      (tracks.height ??= []).push(0, 0.91 + 0.014 * f, 0);
      continue;
    }
    if (name === 'crawl') {
      rot('Hips', -1.28, 0, 0.07 * f);
      rot('Chest', -0.12);
      rot('Head', 1.18, 0.13 * f);
      for (const [k, side] of [
        ['L', -1],
        ['R', 1],
      ]) {
        rot('Arm' + k, 1.4 + side * f * 0.55, 0, side * 0.32);
        rot('Fore' + k, 0.75 - side * f * 0.41);
        rot('Leg' + k, 0.06 + side * f * 0.19);
        rot('Shin' + k, -0.16);
      }
      (tracks.height ??= []).push(0, 0.29 + 0.025 * f, 0);
      continue;
    }
    if (name === 'lean') {
      // Slumped on their feet, chin on chest, barely swaying.
      rot('Hips', 0.05, 0, 0.03 * f);
      rot('Chest', -0.26 + 0.03 * f, 0.1, 0.13);
      rot('Head', -0.52 + 0.05 * f, 0.12 * Math.sin(a * 2), 0.34);
      rot('LegL', 0.13, 0, -0.07);
      rot('ShinL', -0.2);
      rot('LegR', -0.08, 0, 0.12);
      rot('ShinR', -0.06);
      rot('ArmL', 0.12 + 0.03 * f, 0, -0.03);
      rot('ForeL', 0.16);
      rot('ArmR', 0.2 - 0.03 * f, 0, 0.06);
      rot('ForeR', 0.3);
      (tracks.height ??= []).push(0, 0.92, 0);
      continue;
    }
    if (name === 'drag') {
      // One leg steps; the other is hauled along behind it.
      const lift = Math.max(0, Math.cos(a));
      rot('Hips', -0.05, 0.16 * f, 0.1 * f);
      rot('Chest', -0.33, -0.12 * f, 0.15);
      rot('Head', -0.1 + 0.07 * f, 0.1, 0.36);
      rot('LegL', 0.1 + 0.34 * f, 0, -0.05);
      rot('ShinL', -0.12 - 0.5 * lift);
      rot('LegR', -0.2 - 0.2 * f, 0, 0.2);
      rot('ShinR', -0.05);
      rot('ArmL', 0.62 + 0.1 * f, 0, -0.1);
      rot('ForeL', 0.35);
      rot('ArmR', 0.15 - 0.08 * f, 0, 0.05);
      rot('ForeR', 0.12);
      (tracks.height ??= []).push(0, 0.9 + 0.02 * f, 0);
      continue;
    }
    if (name === 'feast') {
      rot('Hips', -0.5, 0, 0.03 * f);
      rot('Chest', -0.62 + 0.07 * Math.sin(a * 2), 0.12 * f);
      rot('Head', -0.1 + 0.22 * Math.sin(a * 2), 0.2 * f, 0.12);
      rot('LegL', 1.95, 0, -0.16);
      rot('ShinL', -2.0);
      rot('LegR', 1.0, 0, 0.2);
      rot('ShinR', -2.2);
      rot('ArmL', 1.25 + 0.3 * f, 0, 0.16);
      rot('ForeL', 0.35 - 0.3 * f);
      rot('ArmR', 1.25 - 0.3 * f, 0, -0.16);
      rot('ForeR', 0.35 + 0.3 * f);
      (tracks.height ??= []).push(0, 0.47, 0);
      continue;
    }
    if (name === 'loom') {
      rot('Hips', 0, 0, 0.05 * f);
      rot('Chest', -0.34 + 0.03 * Math.sin(a * 2), 0.05 * f, 0.05 * f);
      rot('Head', -0.44, 0.1 * f, 0.16 + 0.1 * f);
      for (const [k, side] of [['L', -1], ['R', 1]]) {
        rot('Leg' + k, side * 0.07, 0, side * 0.09);
        rot('Shin' + k, -0.1);
        rot('Arm' + k, 0.34 + side * 0.08 * f, 0, side * 0.1);
        rot('Fore' + k, 0.42);
      }
      (tracks.height ??= []).push(0, 0.925, 0);
      continue;
    }
    if (name === 'overwatch') {
      rot('Hips', -0.12);
      rot('Chest', -0.34 + 0.018 * f);
      rot('Head', 0.3, 0.1 + 0.16 * Math.sin(a), 0.1);
      rot('LegL', 1.5);
      rot('ShinL', -1.62);
      rot('LegR', 0.02, 0, 0.12);
      rot('ShinR', -1.6);
      rot('ArmL', 1.42, -0.5, -0.1);
      rot('ForeL', 0.52, -0.3);
      rot('ArmR', 0.95, -0.1, 0.2);
      rot('ForeR', 1.2);
      (tracks.height ??= []).push(0, 0.5, 0);
      continue;
    }
    if (name === 'sit') {
      rot('Hips', 0);
      rot('Chest', -0.19 + 0.025 * f, 0, 0.12);
      rot('Head', -0.48 + 0.035 * f, 0.12, 0.32);
      for (const k of ['L', 'R']) {
        const left = k === 'L';
        rot('Leg' + k, left ? 2.29 : 1.78, left ? 0.22 : -0.28);
        rot('Shin' + k, left ? -1.71 : -0.65);
        rot('Arm' + k, left ? 0.96 : 0.26, 0, left ? -0.25 : 0.35);
        rot('Fore' + k, left ? 0.55 : 0.34);
      }
      (tracks.height ??= []).push(0, 0.176, 0);
      continue;
    }
    const hit = name === 'hit' ? pulse : 0,
      up = name === 'jump' ? pulse : 0;
    rot('Hips', down * 1.55, 0, 0.08 * f * stride * (z ? gait.sway : 1));
    rot('Chest', (z ? (-0.2 + gait.lean) * (1 - down) : -0.09) - stride * 0.13 + hit * 0.58 + 0.016 * f, z ? 0.09 * f * stride * gait.sway : 0, 0.04 * f * (z ? gait.sway : 1));
    rot('Head', z ? 0.14 - gait.lean * 0.7 + 0.05 * Math.sin(a * 2) : 0.06, 0.06 * f, z ? gait.head + 0.08 * f : 0);
    for (const s of [-1, 1]) {
      let k = s < 0 ? 'L' : 'R',
        swing = s * f * stride,
        side = name === 'left' ? -1 : name === 'right' ? 1 : 0;
      rot('Leg' + k, swing + up * (s > 0 ? 1 : 0.35) + (z && gait.low ? 0.3 : 0), 0, s * (0.102 + (z ? gait.wide || 0 : 0)) + side * swing);
      rot('Shin' + k, -Math.max(0, -s * Math.cos(a)) * Math.abs(stride) * 1.48 - 0.1 - up * 0.8 - (z && gait.low ? 0.45 : 0));
      if (z) {
        const run = gait.pump && stride > 0.6 ? gait.pump : 0;
        rot('Arm' + k, (0.88 + gait.arm) * (1 - down * 0.8) * (1 - 0.45 * run) - (0.45 + run) * swing + (s > 0 ? 0.12 : -0.1) + (name === 'attack' ? 1.27 * pulse : 0), 0, s * (0.21 + 0.05 * f + 0.5 * down));
        rot('Fore' + k, 0.36 + 0.12 * f + 0.6 * run);
        rot('Hand' + k, -0.35 + 0.1 * f);
      } else {
        const raised = name === 'aim' || name === 'fire',
          load = name === 'reload' ? pulse : 0;
        rot(
          'Arm' + k,
          (s > 0 ? 0.89 : 1.12) + (raised ? 0.24 : 0) - load * 0.4 - stride * 0.26,
          s < 0 ? -0.56 : -0.06,
          s * 0.09,
        );
        rot(
          'Fore' + k,
          (s > 0 ? 1.14 : 0.66) + load * 0.8 + (name === 'fire' ? 0.13 * pulse : 0),
          s < 0 ? -0.49 : 0,
        );
        rot('Hand' + k, s > 0 ? -(2.03 + (raised ? 0.24 : 0)) + stride * 0.26 : 0);
      }
    }
    (tracks.height ??= []).push(0, 0.94 - (z ? gait.low || 0 : 0) * (1 - down) - 0.82 * down + Math.abs(stride * f) * 0.056 - 0.07 * up, 0);
  }
  const c = new T.AnimationClip(
    id,
    duration,
    Object.entries(tracks).map(([b, v]) =>
      b === 'height'
        ? new T.VectorKeyframeTrack('Hips.position', times, v)
        : new T.QuaternionKeyframeTrack(b + '.quaternion', times, v),
    ),
  );
  clips.set(id, c);
  return c;
}
// The shared bind pose, in metres. Every sculpt is weighted to these joints.
export const joints = [
  ['Hips', null, 0, 0.94], ['Chest', 'Hips', 0, 1.06], ['Head', 'Chest', 0, 1.51],
  ['ArmL', 'Chest', -0.218, 1.365], ['ForeL', 'ArmL', -0.218, 1.068], ['HandL', 'ForeL', -0.218, 0.808],
  ['ArmR', 'Chest', 0.218, 1.365], ['ForeR', 'ArmR', 0.218, 1.068], ['HandR', 'ForeR', 0.218, 0.808],
  ['LegL', 'Hips', -0.107, 0.922], ['ShinL', 'LegL', -0.107, 0.486], ['LegR', 'Hips', 0.107, 0.922], ['ShinR', 'LegR', 0.107, 0.486],
];
export function skeleton() {
  const bones = {};
  for (const [name, parent, x, y] of joints) {
    const b = (bones[name] = new T.Bone()), up = joints.find((j) => j[0] === parent);
    b.name = name;
    b.position.set(x - (up?.[2] ?? 0), y - (up?.[3] ?? 0), 0);
    if (parent) bones[parent].add(b);
  }
  return bones;
}
export const inverses = joints.map(([, , x, y]) => new T.Matrix4().makeTranslation(-x, -y, 0));
// Vertex alpha is the surface finish baked by tools/people.mjs. Pores and weave
// come from a small tiling grain so skin holds up at arm's length.
export function flesh(tint, grain, dead) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, color: tint, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.vertexShader = 'varying vec3 bindAt;varying vec3 bindNormal;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n bindAt=position;bindNormal=normal;');
    shader.fragmentShader = 'varying vec3 bindAt;varying vec3 bindNormal;uniform sampler2D grain;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        float lit=step(.985,vColor.a);
        float roughnessFactor=mix(vColor.a,.12,lit);
        vec3 side=abs(bindNormal);side/=side.x+side.y+side.z+.001;
        vec3 pore=(texture2D(grain,bindAt.zy*17.).rgb*side.x+texture2D(grain,bindAt.xz*17.).rgb*side.y+texture2D(grain,bindAt.xy*17.).rgb*side.z)-.5;
        float close=exp(-length(vViewPosition)*.42)*(1.-lit);
        diffuseColor.rgb*=1.+pore.b*.42*close;
        roughnessFactor=clamp(roughnessFactor+pore.b*.3*close,.04,1.);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(normal+mat3(viewMatrix)*vec3(pore.r,pore.g,-pore.r)*.42*close);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*lit*${dead ? '1.9' : '.0'};
        ${dead ? 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.05,.045,.05)*pow(1.-abs(dot(normalize(vViewPosition),normal)),2.);' : 'totalEmissiveRadiance+=diffuseColor.rgb*.035;'}`);
  };
  m.customProgramCacheKey = () => 'flesh' + !!dead;
  return m;
}
export function grainMap() {
  const n = 128, pixels = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const x = i % n, y = Math.floor(i / n), cell = Math.sin(x * 0.785) * Math.sin(y * 0.785) * 40;
    for (let k = 0; k < 3; k++) pixels[i * 4 + k] = 128 + (Math.random() - 0.5) * 150 + (k === 2 ? cell : 0);
    pixels[i * 4 + 3] = 255;
  }
  const grain = new T.DataTexture(pixels, n, n);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.minFilter = T.LinearMipmapLinearFilter;
  grain.magFilter = T.LinearFilter;
  grain.generateMipmaps = true;
  grain.needsUpdate = true;
  return grain;
}
