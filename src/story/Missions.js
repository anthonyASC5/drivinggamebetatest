import * as T from 'three';

// Side missions. Each entry describes itself completely, and the engine below
// runs any of them: offer, accept, objectives, timer, failure and reward.
export const missions = {
  'dead-on-arrival': {
    id: 'dead-on-arrival',
    title: 'Dead on Arrival',
    description: 'Mia is hurt and holed up in an alley across the city. Get the medical supplies to her before she runs out of time.',
    location: { name: 'Ambulance', x: 231, z: -14.4 },
    difficulty: 'Medium',
    time: 150,
    objectives: [{ id: 'deliver', text: 'Take the medical supplies to Mia', marker: 'mia' }],
    completion: 'Hand Mia the supplies before the timer runs out',
    failure: { time: 'Mia ran out of time', death: 'You died with the supplies' },
    rewards: { coins: 5000 },
    prerequisites: [],
  },
  'cleanup-on-aisle-6': {
    id: 'cleanup-on-aisle-6',
    title: 'Cleanup on Aisle 6',
    description: 'The supermarket still has stock and the lights are on. Collect six supplies. The doors will not stay automatic for long.',
    location: { name: 'Supermarket', x: 0, z: 0 },
    difficulty: 'Hard',
    objectives: [
      { id: 'collect', text: 'Collect the six supplies', count: 6 },
      { id: 'leave', text: 'Get out through the front doors' },
    ],
    completion: 'Collect everything and leave before the countdown ends',
    failure: { time: 'The store closed with you inside', death: 'You died in the supermarket' },
    rewards: { coins: 3500, meds: 2, ammo: 2 },
    prerequisites: [],
  },
};

export function missionEngine(w, on) {
  // 'available', 'active' or 'done'. A failed mission becomes available again.
  const status = {}, waypoints = {};
  let active = null, offer = null, answer = null;
  const reset = () => {
    for (const id of Object.keys(missions)) status[id] = 'available';
    active = offer = null;
  };
  reset();
  const open = (m) => status[m.id] === 'available' && m.prerequisites.every((id) => status[id] === 'done');
  const api = {
    missions,
    status,
    waypoints,
    get active() {
      return active;
    },
    get offer() {
      return offer;
    },
    // Missions that can be started now, for the map and the street markers.
    get available() {
      return Object.values(missions).filter(open);
    },
    // Put the briefing up. `accepted` runs once the player has held X.
    propose(id, accepted) {
      if (active || !open(missions[id])) return false;
      offer = missions[id];
      answer = accepted;
      on.offer(offer);
      return true;
    },
    decline() {
      if (!offer) return;
      offer = null;
      on.offer(null);
    },
    accept() {
      if (!offer) return;
      const m = offer, begin = answer;
      offer = null;
      active = { id: m.id, mission: m, step: 0, left: m.time ?? null };
      status[m.id] = 'active';
      on.offer(null);
      on.start(m);
      begin?.(active);
    },
    // Finish one objective; finishing the last one finishes the mission.
    advance(id) {
      if (!active || active.mission.objectives[active.step]?.id !== id) return;
      active.step++;
      if (active.step < active.mission.objectives.length) return on.step(active);
      const { mission } = active, { coins = 0, meds = 0, ammo = 0 } = mission.rewards, { g } = w;
      status[mission.id] = 'done';
      active = null;
      g.coins += coins;
      g.meds = Math.min(3, g.meds + meds);
      if (ammo) w.supply(ammo);
      on.done(mission);
    },
    // Walked away before it really began: no failure, it is simply there again.
    abandon() {
      if (!active) return;
      status[active.id] = 'available';
      active = null;
    },
    fail(reason) {
      if (!active) return;
      const { mission } = active;
      status[mission.id] = 'available';
      active = null;
      on.fail(mission, mission.failure[reason]);
    },
    // Where the current objective is, if it is a place.
    get target() {
      if (!active) return null;
      const step = active.mission.objectives[active.step], at = waypoints[step.marker];
      return at ? { name: active.mission.title, x: at.x, y: at.y, z: at.z } : null;
    },
    update(dt) {
      if (!active) return;
      if (active.left !== null && (active.left -= dt) <= 0) api.fail('time');
    },
    reset,
  };
  return api;
}

// The shortest way along the streets, as points to draw. Every road runs the
// whole length of the city, so two turns are always enough.
export function route(from, to, roads) {
  const nearest = (p) => {
    let best = null;
    for (const r of roads) for (const axis of ['x', 'z']) {
      const d = Math.abs(p[axis] - r);
      if (!best || d < best.d) best = { d, axis, r, x: axis === 'x' ? r : p.x, z: axis === 'z' ? r : p.z };
    }
    return best;
  };
  const a = nearest(from), b = nearest(to), path = [from, a];
  if (a.axis === b.axis && a.r !== b.r) {
    const other = a.axis === 'x' ? 'z' : 'x', r = roads.reduce((m, q) => (Math.abs(q - a[other]) + Math.abs(q - b[other]) < Math.abs(m - a[other]) + Math.abs(m - b[other]) ? q : m));
    path.push({ [a.axis]: a.r, [other]: r }, { [b.axis]: b.r, [other]: r });
  } else if (a.axis !== b.axis) path.push({ [a.axis]: a.r, [b.axis]: b.r });
  path.push(b, to);
  return path.map(({ x, z }) => [x, z]);
}

// --- What the player sees --------------------------------------------------------------
export function missionHUD(camera, roads) {
  document.body.insertAdjacentHTML('beforeend', `
    <div id="offer" hidden><small></small><h2></h2><p></p><dl><dt>Objective</dt><dd></dd><dt>Difficulty</dt><dd></dd><dt>Reward</dt><dd>??</dd></dl><div class="hold"><i></i><span>Hold X &nbsp;Accept</span><span>Tap X &nbsp;Not now</span></div></div>
    <div id="stats2" hidden><h2></h2><div class="meters"></div><p></p><div class="hold"><i></i><span>Hold X &nbsp;Buy</span><span>Tap X &nbsp;Close</span></div></div>
    <div id="job" hidden><b></b><span></span><time></time></div>
    <div id="outcome" aria-live="polite"><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="27"/><path/></svg><small></small><b></b><span></span></div>
    <div id="waymarks" aria-hidden="true"></div>`);
  const $ = (id) => document.getElementById(id), at = new T.Vector3(), pins = new Map();
  const text = (o, v) => o.textContent !== String(v) && (o.textContent = v);
  let shown = '', drawn = 0;
  const clock = (s) => Math.floor(Math.max(0, Math.ceil(s)) / 60) + ':' + String(Math.max(0, Math.ceil(s)) % 60).padStart(2, '0');
  function outcome(good, title, line) {
    const o = $('outcome');
    o.querySelector('path').setAttribute('d', good ? 'M18 31L27 40L43 21' : 'M20 20L40 40M40 20L20 40');
    text(o.querySelector('small'), good ? 'Mission complete' : 'Mission failed');
    text(o.querySelector('b'), title);
    const sum = o.querySelector('span'), coins = good ? line : 0;
    text(sum, good ? '' : line);
    o.className = '';
    void o.offsetWidth;
    o.className = good ? 'good' : 'bad';
    // The reward is only revealed now, counting up.
    if (good) {
      const start = performance.now(), tick = () => {
        const k = Math.min(1, Math.max(0, (performance.now() - start - 700) / 1100));
        text(sum, '+' + Math.round(coins.coins * (1 - (1 - k) ** 3)).toLocaleString() + ' coins' + (k === 1 ? (coins.meds ? ` · ${coins.meds} medkits` : '') + (coins.ammo ? ' · Ammunition' : '') : ''));
        if (k < 1) requestAnimationFrame(tick);
      };
      tick();
    }
  }
  function offer(m) {
    $('offer').hidden = !m;
    if (!m) return;
    const o = $('offer'), dd = o.querySelectorAll('dd');
    text(o.querySelector('small'), 'Side mission · ' + m.location.name);
    text(o.querySelector('h2'), m.title);
    text(o.querySelector('p'), m.description);
    text(dd[0], m.completion);
    text(dd[1], m.difficulty);
  }
  function stats(car) {
    $('stats2').hidden = !car;
    if (!car) return;
    const o = $('stats2');
    text(o.querySelector('h2'), car.name);
    o.querySelector('.meters').innerHTML = [['Top speed', car.topMph / 215, car.topMph + ' mph'], ['Acceleration', car.power / 1.55, ''], ['Grip', car.grip / 1.25, ''], ['Weight', (car.w * car.l * car.h) / 12, '']]
      .map(([label, k, note]) => `<div>${label}<em>${note}</em><i style="--v:${Math.min(1, k)}"></i></div>`).join('');
    text(o.querySelector('p'), car.price.toLocaleString() + ' coins');
  }
  // One diamond per place worth going to, held at the edge of the view while
  // the current objective is behind you.
  function pin(id, spot, eye, firm) {
    let o = pins.get(id);
    if (!o) {
      o = document.createElement('div');
      o.innerHTML = '<i></i><b></b><span></span>';
      $('waymarks').append(o);
      pins.set(id, o);
    }
    o.live = true;
    at.set(spot.x, (spot.y ?? 0.1) + 2.5, spot.z);
    const far = Math.hypot(spot.x - eye.x, spot.z - eye.z);
    at.applyMatrix4(camera.matrixWorldInverse);
    const behind = at.z > -0.2;
    at.applyMatrix4(camera.projectionMatrix);
    let { x, y } = at;
    if (behind) [x, y] = [-x, -1];
    const out = behind || Math.abs(x) > 0.9 || Math.abs(y) > 0.8;
    if (out && firm) {
      const k = Math.min(0.9 / Math.max(1e-4, Math.abs(x)), 0.8 / Math.max(1e-4, Math.abs(y)));
      x *= k;
      y *= k;
    }
    o.style.display = out && !firm ? 'none' : '';
    o.className = firm ? 'firm' : '';
    o.style.transform = `translate(${((x + 1) * innerWidth) / 2}px,${((1 - y) * innerHeight) / 2}px)`;
    text(o.children[1], spot.name);
    text(o.children[2], Math.round(far) + ' m');
  }
  return {
    outcome,
    offer,
    stats,
    hold(k) {
      for (const id of ['offer', 'stats2']) $(id).style.setProperty('--hold', k);
    },
    draw({ jobs, eye, outside, target, counted, left }) {
      const { active } = jobs, now = performance.now();
      $('job').hidden = !active;
      if (active) {
        const [title, line, time] = $('job').children, step = active.mission.objectives[active.step];
        text(title, active.mission.title);
        text(line, step.text + (step.count ? ` · ${counted} of ${step.count}` : ''));
        const rest = active.left ?? left;
        text(time, rest == null ? '' : clock(rest));
        time.className = rest != null && rest < 20 ? 'late' : '';
      }
      for (const o of pins.values()) o.live = false;
      if (outside) {
        camera.updateMatrixWorld();
        if (jobs.target) pin('goal', jobs.target, eye, true);
        else if (!active) for (const m of jobs.available) if (Math.abs(Math.hypot(m.location.x - eye.x, m.location.z - eye.z) - 80) < 73) pin(m.id, { ...m.location, name: m.title }, eye, false);
      }
      for (const o of pins.values()) if (!o.live) o.style.display = 'none';
      // The way there, along the streets.
      if (now - drawn < 250) return;
      drawn = now;
      const d = outside && target ? 'M' + route(eye, target, roads).map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L') : '';
      if (d !== shown) for (const id of ['gps', 'gpsBig']) $(id)?.setAttribute('d', (shown = d));
    },
  };
}
