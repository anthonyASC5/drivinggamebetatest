import * as T from 'three';

// The endless road. A seed decides the order of districts, every bend and every
// rise; the same seed always unrolls the same highway. Positions along it are
// kept in double precision and only become scene coordinates relative to a
// moving origin, so the ten-thousandth kilometre is as steady as the first.
export const LANE = 3.7, CHUNK = 300, STEP = 5, EDGE = 1.6, SHOULDER = 2.7;
// The far carriageway, measured from this side's left edge line.
export const OPPOSITE = { near: -3.9, lanes: 3, far: -3.9 - 3 * LANE - 2.6 };
const N = CHUNK / STEP, { clamp, lerp, smoothstep, damp } = T.MathUtils;

// height: metres above the sea. drop: how far the ground lies below the road.
// next: where the highway may go from here. span: chunks, shortest to longest.
export const biomes = {
  downtown: { name: 'Downtown Expressway', height: 14, drop: 5.5, span: [4, 7], lanes: [4, 6], next: ['elevated', 'tunnel', 'waterfront', 'industrial'] },
  waterfront: { name: 'Waterfront Highway', height: 8, drop: 1.2, span: [4, 7], lanes: [3, 4], next: ['suspension', 'truss', 'downtown', 'industrial'] },
  suspension: { name: 'Suspension Bridge', height: 38, drop: 38, span: [4, 4], lanes: [4], next: ['downtown', 'waterfront', 'elevated'], straight: true, sea: true },
  truss: { name: 'Steel Truss Bridge', height: 27, drop: 27, span: [2, 3], lanes: [3, 4], next: ['industrial', 'suburban', 'waterfront'], straight: true, sea: true },
  tunnel: { name: 'Underground Tunnel', height: 6, drop: -8.5, span: [3, 5], lanes: [3, 4], next: ['downtown', 'industrial', 'airport', 'waterfront'] },
  industrial: { name: 'Industrial District', height: 11, drop: 0.5, span: [4, 6], lanes: [3, 4], next: ['suburban', 'waterfront', 'truss', 'airport'] },
  suburban: { name: 'Suburban Highway', height: 15, drop: 0.5, span: [4, 7], lanes: [3, 4], next: ['airport', 'downtown', 'tunnel', 'industrial'] },
  airport: { name: 'Airport Expressway', height: 12, drop: 0.5, span: [4, 6], lanes: [4, 6], next: ['elevated', 'suburban', 'downtown'] },
  elevated: { name: 'Elevated Metropolitan Highway', height: 25, drop: 14, span: [4, 6], lanes: [4, 6], next: ['downtown', 'tunnel', 'waterfront', 'suspension'] },
};
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const seedOf = (text) => {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
// Every run starts here: out of the workshop, along a service road, up the ramp
// and into a lane of its own that then runs out. Metres from ENTRY; `off` is to
// the right of the extra lane, `low` how much of the drop is still to climb.
export const ENTRY = 300, GORE = 295, JOINED = 335, HIGHWAY = 905;
const STREET = 34, SHIFT = [92, 350], CLIMB = [100, 285];
export function entryAt(u) {
  if (u < 0 || u > JOINED) return null;
  return { off: STREET * (1 - smoothstep(u, ...SHIFT)), low: 1 - smoothstep(u, ...CLIMB) };
}
// Ramps leave from, or arrive at, the extra lane. Offset is metres right of it.
export function ramp(plan, u) {
  if (plan.feature === 'exit' && u >= 0.56) return { off: 31 * Math.pow((u - 0.56) / 0.44, 1.7), low: smoothstep(u, 0.66, 0.99) };
  if (plan.feature === 'merge' && u <= 0.33) return { off: 31 * Math.pow((0.33 - u) / 0.33, 1.7), low: 1 - smoothstep(u, 0.01, 0.24) };
  return null;
}
export function makeTrack(seed, start = 'downtown') {
  const rand = random(seed), chunks = new Map(), origin = { x: 0, z: 0 };
  // Districts are drawn well ahead of the asphalt so that the road can climb
  // and straighten in time for a bridge.
  const line = [], recent = [];
  function district() {
    const last = line.at(-1);
    let id = start;
    if (last) {
      const fresh = biomes[last.id].next.filter((n) => !recent.slice(-3).includes(n)), pool = fresh.length ? fresh : biomes[last.id].next;
      id = pool[Math.floor(rand() * pool.length)];
    }
    // Water and tunnels have no street to start from, so the road leads up to them.
    const lead = !last && ({ suspension: 'elevated', tunnel: 'downtown', waterfront: 'downtown' }[start] ?? null);
    if (lead) {
      const { lanes } = biomes[start], n = lanes[Math.floor(rand() * lanes.length)];
      line.push({ id: lead, first: 0, count: 3, lanes: n }, { id: start, first: 3, count: biomes[start].span[0], lanes: n });
      recent.push(lead, start);
      return;
    }
    recent.push(id);
    const { span, lanes } = biomes[id], first = last ? last.first + last.count : 0, count = span[0] + Math.floor(rand() * (span[1] - span[0] + 1));
    line.push({ id, first, count, lanes: lanes[Math.floor(rand() * lanes.length)] });
  }
  function districtAt(i) {
    while (!line.length || line.at(-1).first + line.at(-1).count <= i) district();
    for (let k = line.length - 1; k >= 0; k--) if (line[k].first <= i) return line[k];
    return line[0];
  }
  const pen = { x: 0, z: 0, y: biomes[districtAt(0).id].height, h: 0, k: 0, kGoal: 0, bend: 980, grade: 0, drop: biomes[districtAt(0).id].drop, lanes: districtAt(0).lanes, aux: 0, wave: rand() * 9, next: 0 };
  function lay() {
    const i = pen.next++, here = districtAt(i), after = districtAt(i + 1), later = districtAt(i + 2), biome = biomes[here.id], last = i === here.first + here.count - 1, first = i === here.first && i > 0;
    const straight = biome.straight || (last && biomes[after.id].straight), seedHere = Math.floor(rand() * 4294967296);
    // What this stretch has on it, besides scenery.
    let feature = i === 1 || i === 2 ? 'entry' : null;
    const pick = rand();
    if (i > 2 && !last && !first && !biome.straight && here.id !== 'tunnel') feature = pick < 0.17 ? 'works' : pick < 0.36 ? 'exit' : pick < 0.55 ? 'merge' : null;
    const from = here.lanes, to = last && !biomes[after.id].straight ? after.lanes : from;
    // Bridges and tunnels are joined at the width they were built with.
    const wanted = last ? after.lanes : from, lanes0 = pen.lanes, lanes1 = last ? wanted : to;
    const plan = { i, s0: i * CHUNK, biome: here.id, before: i ? districtAt(i - 1).id : here.id, after: after.id, first, last, feature, seed: seedHere, lanes0, lanes1, district: here, samples: [] };
    for (let n = 0; n <= N; n++) {
      const s = plan.s0 + n * STEP, u = n / N;
      const taper = lanes0 === lanes1 ? lanes0 : lerp(lanes0, lanes1, smoothstep(u, 0.2, 0.75));
      let aux = 0;
      if (feature === 'exit') aux = smoothstep(u, 0.06, 0.24) * (1 - smoothstep(u, 0.72, 0.84));
      if (feature === 'merge') aux = smoothstep(u, 0.27, 0.31) * (1 - smoothstep(u, 0.72, 0.96));
      if (feature === 'entry') aux = smoothstep(s - ENTRY, 285, 330) * (1 - smoothstep(s - ENTRY, 450, 575));
      const works = feature === 'works' ? smoothstep(u, 0.12, 0.34) * (1 - smoothstep(u, 0.84, 0.9)) : 0;
      plan.samples.push({ s, x: pen.x, y: pen.y, z: pen.z, h: pen.h, k: pen.k, grade: pen.grade, bank: clamp(pen.k * 22, -0.045, 0.045), drop: pen.drop, lanes: taper, aux, works });
      if (n === N) break;
      // Bends come and go gradually, and the road keeps returning to its bearing.
      pen.bend -= STEP;
      if (straight) pen.kGoal = 0;
      else if (pen.bend < 0) {
        pen.bend = 240 + rand() * 520;
        const calm = rand() < 0.26, side = Math.abs(pen.h) > 0.5 ? -Math.sign(pen.h) : rand() < 0.5 ? -1 : 1;
        pen.kGoal = calm ? 0 : side * (0.32 + 0.68 * rand()) * (here.id === 'tunnel' ? 1 / 1150 : here.id === 'airport' ? 1 / 1300 : 1 / 820);
      }
      if (Math.abs(pen.h) > 0.95 && pen.kGoal * pen.h > 0) pen.kGoal *= -0.7;
      const ease = straight ? 1 / 820 / 110 : 1 / 820 / 150;
      pen.k += clamp(pen.kGoal - pen.k, -ease * STEP, ease * STEP);
      // Grades look one or two chunks ahead: a bridge is climbed to, not jumped onto.
      const lead = u > 0.35 ? (u > 0.7 && biomes[later.id].height > 20 ? later : after) : here;
      const goal = biomes[lead.id].height + (biome.sea ? 0 : 1.7 * Math.sin((s + pen.wave * 200) / 210));
      const wish = clamp((goal - pen.y) / 190, -0.036, 0.036);
      pen.grade += clamp(wish - pen.grade, -0.00026 * STEP, 0.00026 * STEP);
      const mid = pen.h + (pen.k * STEP) / 2;
      pen.x -= Math.sin(mid) * STEP;
      pen.z -= Math.cos(mid) * STEP;
      pen.h += pen.k * STEP;
      pen.y += pen.grade * STEP;
      const dropGoal = biome.sea ? pen.y : u > 0.72 && last && !biomes[after.id].sea ? biomes[after.id].drop : biome.drop;
      pen.drop = biome.sea ? pen.y : pen.drop + clamp(dropGoal - pen.drop, (dropGoal < -5 ? -0.21 : -0.11) * STEP, 0.11 * STEP);
    }
    pen.lanes = lanes1;
    chunks.set(i, plan);
    return plan;
  }
  const chunk = (i) => {
    while (pen.next <= i) lay();
    return chunks.get(i);
  };
  const place = { x: 0, y: 0, z: 0, h: 0, k: 0, grade: 0, bank: 0, drop: 0, lanes: 0, aux: 0, works: 0, plan: null };
  // Everything about the road at `s` metres, `d` metres right of the left edge line.
  function at(s, d = 0, out = place) {
    s = Math.max(0, s);
    const plan = chunk(Math.floor(s / CHUNK)) ?? chunks.get(Math.min(...chunks.keys())), u = clamp((s - plan.s0) / STEP, 0, N - 1e-6), n = Math.floor(u), t = u - n, a = plan.samples[n], b = plan.samples[n + 1];
    out.h = a.h + (b.h - a.h) * t;
    out.k = a.k + (b.k - a.k) * t;
    out.grade = a.grade + (b.grade - a.grade) * t;
    out.bank = a.bank + (b.bank - a.bank) * t;
    out.drop = a.drop + (b.drop - a.drop) * t;
    out.lanes = a.lanes + (b.lanes - a.lanes) * t;
    out.aux = a.aux + (b.aux - a.aux) * t;
    out.works = a.works + (b.works - a.works) * t;
    // The bow between two samples, so motion along it has no corners.
    const bow = (-a.k * STEP * STEP * t * (1 - t)) / 2, c = Math.cos(out.h), q = Math.sin(out.h);
    out.x = a.x + (b.x - a.x) * t - origin.x + c * (d + bow);
    out.z = a.z + (b.z - a.z) * t - origin.z - q * (d + bow);
    out.y = a.y + (b.y - a.y) * t + d * out.bank;
    out.plan = plan;
    return out;
  }
  // The on-ramp beside `s`: where its middle runs, how it slopes and turns.
  const slip = { mid: 0, left: 0, right: 0, y: 0, grade: 0, turn: 0, u: 0 };
  function entry(s) {
    const u = s - ENTRY, e = entryAt(u);
    if (!e) return null;
    const next = entryAt(u + 1) ?? { off: 0, low: 0 }, p = at(s, 0, probe);
    slip.u = u;
    slip.mid = p.lanes * LANE + LANE * 0.5 + e.off + 0.6;
    slip.left = slip.mid - 3.6;
    slip.right = slip.mid + 3.6;
    slip.y = -e.low * (Math.max(p.drop, 0.35) - 0.08);
    slip.grade = (e.low - next.low) * Math.max(p.drop, 0.35);
    // How far its heading is turned from the road's: to the left as it closes in.
    slip.turn = Math.atan(e.off - next.off);
    return slip;
  }
  const probe = { ...place };
  return {
    origin,
    chunk,
    at,
    entry,
    // Where a scene position sits on the road, given a guess that is close.
    locate(x, z, s, out) {
      for (let i = 0; i < 3; i++) {
        at(s, 0, probe);
        s = Math.max(0, s - (x - probe.x) * Math.sin(probe.h) - (z - probe.z) * Math.cos(probe.h));
      }
      at(s, 0, probe);
      out.s = s;
      out.d = (x - probe.x) * Math.cos(probe.h) - (z - probe.z) * Math.sin(probe.h);
      return out;
    },
    // How far right a car may go here, and how many lanes are open.
    limit: (p) => p.lanes * LANE + p.aux * LANE + SHOULDER - p.works * (LANE + SHOULDER - 0.3),
    prune(before) {
      for (const i of chunks.keys()) if (i < before) chunks.delete(i);
      while (line.length > 2 && line[1].first < before - 1) line.shift();
    },
    get kept() {
      return chunks.size;
    },
  };
}
