import * as T from 'three';
import { floats } from './systems/Models.js';
import { batch } from './systems/Suite.js';

// Doors, roof and boot come off any car. The body is measured from its own
// outline, the panels are cut away along straight lines (triangles are split,
// not dropped, so the edges are clean), and what was behind them is filled in.
const MID = new Set(['Lamborghini', 'Audi R8', 'Countach', 'Vanta', 'Azure', 'Ember']);
const BEDS = new Set(['Mule', 'Nightjar']);
const WHOLE = new Set(['Fire Truck', 'Ambulance']);
export const deletable = (name) => !WHOLE.has(name);
const soft = /^(Interior|Cabin|Floor|Machined)$/, outline = /Paint|Glass|Windows|Stripe/;

export function cutter(name, spec, body, wheels, base = new T.Vector3()) {
  const swapped = new Map(), frame = new T.Matrix4(), local = new T.Matrix4(), v = new T.Vector3();
  let shape = null, filler = null, last = '';
  const hubs = new Set(wheels.map((w) => w.hub));
  function meshes() {
    const out = [];
    const walk = (o) => {
      if (hubs.has(o) || o.name === 'Fitted' || o.name === 'Behind' || o.name === 'Cockpit' || /^Wheel_/.test(o.name)) return;
      if (o.isMesh && !Array.isArray(o.material)) out.push(o);
      o.children.forEach(walk);
    };
    body.updateWorldMatrix(true, true);
    walk(body);
    frame.copy(body.matrixWorld).invert().premultiply(new T.Matrix4().makeTranslation(base.x, base.y, base.z));
    return out;
  }
  const into = (o) => local.multiplyMatrices(frame, o.matrixWorld);
  // The car's outline seen from the side, a little off centre.
  function measure(list) {
    const { w, l, h } = spec, N = 120, top = new Float32Array(N + 1).fill(0), cut = w * 0.13, bin = (z) => ((z + l) / (2 * l)) * N;
    let bumper = 0;
    const lamps = [];
    for (const o of list) {
      const lamp = !o.material.name && o.geometry.attributes.lampAt, rear = /RearBumper/.test(o.parent?.name + o.name);
      if (!lamp && !rear && !outline.test(o.material.name)) continue;
      const m = into(o), p = floats(o.geometry.attributes.position), ix = o.geometry.index?.array, n = ix ? ix.length : p.length / 3, q = [0, 1, 2].map(() => new T.Vector3());
      for (let i = 0; i < n; i += 3) {
        for (let k = 0; k < 3; k++) q[k].fromArray(p, (ix ? ix[i + k] : i + k) * 3).applyMatrix4(m);
        if (rear) bumper = Math.max(bumper, q[0].y);
        if (lamp && q[0].z > l * 0.8 && q[0].y > 0.45) lamps.push(Math.abs(q[0].x));
        if (!outline.test(o.material.name)) continue;
        const seg = [];
        for (let k = 0; k < 3; k++) {
          const a = q[k], b = q[(k + 1) % 3];
          if (a.x < cut !== b.x < cut) seg.push(v.lerpVectors(a, b, (cut - a.x) / (b.x - a.x)).clone());
        }
        if (seg.length < 2) continue;
        const [a, b] = seg[0].z < seg[1].z ? seg : [seg[1], seg[0]], i0 = Math.max(0, Math.ceil(bin(a.z))), i1 = Math.min(N, Math.floor(bin(b.z)));
        for (let j = i0; j <= i1; j++) {
          const z = (j / N) * 2 * l - l, y = a.y + (b.y - a.y) * (b.z - a.z > 1e-5 ? (z - a.z) / (b.z - a.z) : 0);
          top[j] = Math.max(top[j], y);
        }
      }
    }
    for (let j = 1; j <= N; j++) top[j] ||= top[j - 1];
    const Z = (j) => (j / N) * 2 * l - l, peak = Math.max(...top.slice(N * 0.25, N * 0.8)), step = (2 * l) / N, at = (z) => top[Math.max(0, Math.min(N, Math.round(bin(z))))];
    let a = top.findIndex((y, j) => j > N * 0.2 && y > peak - 0.055), b = N;
    while (b > a && !(top[b] > peak - 0.055)) b--;
    // Down the screen to the cowl, and down the back glass to the deck.
    let c = a, d = b;
    while (c > 4 && (top[c] > peak - 0.13 || (top[c] - top[c - 3]) / (3 * step) > 0.17)) c--;
    while (d < N - 4 && (top[d] > peak - 0.13 || (top[d] - top[d + 3]) / (3 * step) > 0.13)) d++;
    lamps.sort((x, y) => x - y);
    const hub = (front) => wheels.filter((q) => q.front === front).map((q) => frameOf(q.hub))[0];
    const f = hub(true), r = hub(false), belt = Math.min(at(Z(c)), peak - 0.28);
    return { top: peak, roofFront: Z(a), roofRear: Z(b), cowl: Z(c), back: Math.min(Z(d), l - 0.12), belt, backY: Math.min(at(Z(d)), peak - 0.2), tail: at(l - 0.16), bumper: Math.min(bumper || h * 0.42, h * 0.5), f, r, lamp: lamps.length ? lamps[Math.floor(lamps.length * 0.04)] : w * 0.5 };
  }
  const frameOf = (o) => o.getWorldPosition(new T.Vector3()).applyMatrix4(frame);
  // Half-spaces [x, y, z, limit]: a point is inside where the sum stays under it.
  function regions(on) {
    const { w, l } = spec, s = shape, hard = [], inner = [], trim = [];
    // The screen pillar as a line in side view, moved back by `by`.
    const pillar = (by) => {
      const dz = s.roofFront - s.cowl, dy = s.top - s.belt, n = Math.hypot(dz, dy) || 1;
      return [0, dz / n, -dy / n, (s.belt * dz - (s.cowl + by) * dy) / n];
    };
    const beltline = (lift) => {
      const k = (s.backY - s.belt) / Math.max(0.3, s.back - s.cowl);
      return [0, -1, k, -(s.belt + lift - k * s.cowl)];
    };
    if (on.roof) {
      hard.push([beltline(0.03), pillar(0.13), [0, 0, 1, s.back + 0.1]]);
      inner.push([[0, -1, 0, -(s.top - 0.14)], pillar(0.13), [0, 0, 1, s.back + 0.1]]);
    }
    if (on.doors) {
      const { z0, z1, y0 } = door();
      for (const e of [-1, 1]) {
        hard.push([[-e, 0, 0, -w * 0.64], [0, -1, 0, -y0], [0, 1, 0, s.top - 0.1], [0, 0, -1, -z0], [0, 0, 1, z1], pillar(0.14)]);
        // Mirrors moulded into the body go too.
        hard.push([[-e, 0, 0, -w * 0.88], [0, -1, 0, -(s.belt - 0.06)], [0, 0, -1, -(s.cowl - 0.2)], [0, 0, 1, s.cowl + 0.8], [0, 1, 0, s.top - 0.25]]);
        inner.push([[-e, 0, 0, -w * 0.8], [0, -1, 0, -y0], [0, 1, 0, s.top - 0.1], [0, 0, -1, -z0], [0, 0, 1, z1], pillar(0.14)]);
      }
    }
    if (on.trunk) {
      const x = [[1, 0, 0, w * 0.66], [-1, 0, 0, w * 0.66]], low = s.bumper + 0.05, half = Math.min(w * 0.62, Math.max(w * 0.3, s.lamp - 0.03)), narrow = [[1, 0, 0, half], [-1, 0, 0, half]];
      if (BEDS.has(name)) hard.push([...x, [0, -1, 0, -low], [0, 0, -1, -(l - 0.2)]]);
      else if (MID.has(name)) {
        // The engine lid: between the back of the roof and the tail.
        const z0 = Math.min(s.roofRear + 0.14, l - 0.9), k = (at(l - 0.3) - at(z0)) / (l - 0.3 - z0);
        hard.push([[1, 0, 0, w * 0.58], [-1, 0, 0, w * 0.58], [0, 0, -1, -z0], [0, 0, 1, l - 0.26], [0, -1, k, -(at(z0) - k * z0 - 0.13)]]);
      } else if (hatch()) {
        const dz = s.back - s.roofRear, dy = s.top - s.backY, n = Math.hypot(dz, dy) || 1;
        hard.push([...x, [0, -dz / n, -dy / n, -((s.top * dz + (s.roofRear + 0.02) * dy) / n - 0.1)], [0, 1, 0, s.top - 0.03], [0, -1, 0, -(s.backY - 0.02)]]);
        const face = [[0, 1, 0, s.backY - 0.02], [0, -1, 0, -low], [0, 0, -1, -(l - 0.36)]];
        hard.push([...narrow, ...face]);
        trim.push([...x, ...face]);
      } else {
        hard.push([...x, [0, 0, -1, -(s.back + 0.05)], [0, -1, 0, -(Math.min(s.tail, s.backY) - 0.09)]]);
        const face = [[0, 0, -1, -(l - 0.3)], [0, -1, 0, -low], [0, 1, 0, Math.min(s.tail, s.backY) - 0.09]];
        hard.push([...narrow, ...face]);
        trim.push([...x, ...face]);
        // A wing that was part of the body.
        hard.push([[0, -1, 0, -(s.backY + 0.05)], [0, 0, -1, -Math.max(l * 0.7, s.back + 0.05)]]);
      }
    }
    return { hard, inner, trim };
    function at(z) {
      const u = T.MathUtils.clamp((z - s.roofRear) / Math.max(0.1, s.back - s.roofRear), 0, 1);
      return z > s.back ? T.MathUtils.lerp(s.backY, s.tail, T.MathUtils.clamp((z - s.back) / Math.max(0.1, l - 0.16 - s.back), 0, 1)) : T.MathUtils.lerp(s.top, s.backY, u);
    }
  }
  const hatch = () => shape.back > spec.l - 0.42;
  function door() {
    const s = shape, z0 = s.f.z + s.f.y + 0.17;
    return { z0, z1: Math.min(s.r.z - s.r.y - 0.1, z0 + 1.14), y0: spec.h * 0.2 + 0.08 };
  }
  function clip(o, list) {
    const m = into(o).clone(), g = o.geometry, names = Object.keys(g.attributes), size = names.map((k) => g.attributes[k].itemSize), data = names.map((k) => floats(g.attributes[k])), stride = size.reduce((a, b) => a + b, 0);
    const P = data[names.indexOf('position')], count = P.length / 3, S = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) v.fromArray(P, i * 3).applyMatrix4(m).toArray(S, i * 3);
    const src = g.index?.array, n = src ? src.length : count, start = g.drawRange.start, end = Math.min(n, start + g.drawRange.count), index = [], added = [];
    let next = count, touched = false;
    const vertex = (i) => {
      const a = new Float32Array(stride);
      for (let k = 0, c = 0; k < names.length; k++) for (let j = 0; j < size[k]; j++) a[c++] = data[k][i * size[k] + j];
      return { i, x: S[i * 3], y: S[i * 3 + 1], z: S[i * 3 + 2], a };
    };
    const side = (p, q) => q[0] * p.x + q[1] * p.y + q[2] * p.z - q[3];
    const mix = (p, q, t) => {
      const a = new Float32Array(stride);
      for (let k = 0; k < stride; k++) a[k] = p.a[k] + (q.a[k] - p.a[k]) * t;
      return { i: -1, x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t, a };
    };
    const emit = (p) => {
      if (p.i < 0) {
        p.i = next++;
        added.push(p.a);
      }
      return p.i;
    };
    for (let i = start; i + 2 < end; i += 3) {
      const t = src ? [src[i], src[i + 1], src[i + 2]] : [i, i + 1, i + 2];
      const near = list.filter((r) => r.every((q) => t.some((k) => q[0] * S[k * 3] + q[1] * S[k * 3 + 1] + q[2] * S[k * 3 + 2] < q[3])));
      if (!near.length) {
        index.push(...t);
        continue;
      }
      let polys = [t.map(vertex)];
      for (const r of near) {
        const kept = [];
        for (const poly of polys) {
          let inside = poly;
          const out = [];
          for (const q of r) {
            const a = [], b = [];
            for (let k = 0; k < inside.length; k++) {
              const p = inside[k], w = inside[(k + 1) % inside.length], dp = side(p, q), dw = side(w, q);
              (dp <= 0 ? a : b).push(p);
              if (dp <= 0 !== dw <= 0) {
                const c = mix(p, w, dp / (dp - dw));
                a.push(c);
                b.push(c);
              }
            }
            if (b.length > 2) out.push(b);
            inside = a;
            if (inside.length < 3) break;
          }
          if (inside.length < 3) kept.push(poly);
          else {
            touched = true;
            kept.push(...out);
          }
        }
        polys = kept;
      }
      for (const poly of polys) for (let k = 2; k < poly.length; k++) index.push(emit(poly[0]), emit(poly[k - 1]), emit(poly[k]));
    }
    if (!touched) return null;
    const made = new T.BufferGeometry();
    let c = 0;
    names.forEach((k, j) => {
      const a = new Float32Array(next * size[j]);
      a.set(data[j]);
      added.forEach((row, r) => a.set(row.subarray(c, c + size[j]), (count + r) * size[j]));
      made.setAttribute(k, new T.BufferAttribute(a, size[j]));
      c += size[j];
    });
    made.setIndex(index);
    made.computeBoundingSphere();
    return made;
  }
  const dark = new T.MeshStandardMaterial({ color: 0x101113, roughness: 0.86, side: T.DoubleSide }), steel = new T.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.34, metalness: 0.85, side: T.DoubleSide }), cast = new T.MeshStandardMaterial({ color: 0x3a3d41, roughness: 0.55, metalness: 0.6, side: T.DoubleSide }), red = new T.MeshStandardMaterial({ color: 0x7c1512, roughness: 0.4, metalness: 0.3 });
  for (const m of [dark, steel, cast, red]) m.userData.scale = 0;
  // What you see once a panel is gone.
  function fill(on, paint) {
    const k = batch(3), { w, l } = spec, s = shape;
    if (on.doors) {
      const { z0, z1, y0 } = door(), mid = (z0 + z1) / 2, long = z1 - z0, tall = s.belt - y0 - 0.05;
      k.box(dark, 0, y0 - 0.05, mid, w * 1.62, 0.05, long + 0.1, 0.01);
      for (const e of [-1, 1]) {
        k.box(paint, e * w * 0.83, y0 - 0.02, mid, w * 0.2, 0.06, long, 0.02);
        k.box(steel, e * w * 0.83, y0 + 0.014, mid, w * 0.13, 0.006, long * 0.8, 0.002);
        for (const z of [z0, z1]) k.box(paint, e * w * 0.78, y0 + tall / 2, z, w * 0.26, tall, 0.035, 0.012);
        for (const y of [0.28, 0.72]) k.box(steel, e * w * 0.86, y0 + tall * y, z0 + 0.03, 0.05, 0.07, 0.05, 0.008);
      }
    }
    if (on.roof) {
      const from = Math.min(s.roofRear - 0.1, s.back - 0.35), long = Math.max(0.3, (on.trunk && MID.has(name) ? s.roofRear + 0.14 : s.back - (hatch() ? 0.1 : 0)) - from), y = s.belt + ((s.backY - s.belt) * (from + long / 2 - s.cowl)) / Math.max(0.3, s.back - s.cowl);
      k.box(dark, 0, y - 0.02, from + long / 2, w * 1.46, 0.04, long, 0.02, 0, -Math.atan2(s.backY - s.belt, Math.max(0.3, s.back - s.cowl)));
      const high = s.top - 0.03;
      for (const e of [-1, 1]) {
        k.pipe(steel, [[e * w * 0.2, y - 0.1, from + 0.05], [e * w * 0.2, high - 0.09, from + 0.02], [e * w * 0.3, high, from], [e * w * 0.5, high, from], [e * w * 0.6, high - 0.09, from + 0.02], [e * w * 0.6, y - 0.1, from + 0.05]], 0.021, 14, 48);
        k.pipe(steel, [[e * w * 0.4, high - 0.02, from], [e * w * 0.43, (high + y) / 2, from + 0.2], [e * w * 0.45, y, from + 0.4]], 0.016, 12, 20);
      }
      k.rod(steel, 0, (high + y) / 2, from + 0.03, 0.016, w * 1.2, 'x', 14);
    }
    if (on.trunk && !BEDS.has(name)) {
      const low = s.bumper - 0.02, z0 = MID.has(name) ? s.roofRear + 0.12 : hatch() ? l - 0.75 : s.back, z1 = l - (MID.has(name) ? 0.26 : 0.1), mid = (z0 + z1) / 2, long = Math.max(0.3, z1 - z0), wall = Math.max(0.12, (hatch() ? s.backY : Math.min(s.tail, s.backY)) - 0.08 - low);
      k.box(dark, 0, low - 0.02, mid, w * 1.34, 0.04, long, 0.01);
      k.box(dark, 0, low + wall / 2, z0, w * 1.34, wall, 0.03, 0.005);
      for (const e of [-1, 1]) k.box(dark, e * w * 0.67, low + wall / 2, mid, 0.03, wall, long, 0.005);
      if (MID.has(name)) {
        // Vee of cylinders under a plenum, with a brace over the top.
        const y = low + 0.06;
        k.box(cast, 0, y + 0.08, mid, 0.42, 0.2, long * 0.66, 0.03);
        for (const e of [-1, 1]) {
          k.box(red, e * 0.2, y + 0.2, mid, 0.17, 0.1, long * 0.6, 0.03, 0, 0, -e * 0.5);
          for (let i = 0; i < 5; i++) k.pipe(steel, [[e * 0.26, y + 0.17, mid + (i - 2) * long * 0.12], [e * 0.38, y + 0.1, mid + (i - 2) * long * 0.12], [e * 0.4, y - 0.02, mid + long * 0.24]], 0.02, 10, 18);
          k.rod(steel, e * w * 0.3, y + 0.27, mid - long * 0.1, 0.014, w * 0.62, 'x', 12);
        }
        k.box(cast, 0, y + 0.25, mid, 0.17, 0.09, long * 0.55, 0.035);
        for (let i = 0; i < 5; i++) k.box(steel, 0, y + 0.3, mid + (i - 2) * long * 0.11, 0.14, 0.01, 0.025, 0.003);
      } else {
        const r = Math.min(0.27, long * 0.42);
        const tyre = new T.LatheGeometry([[0.55, -0.07], [0.86, -0.08], [1, -0.05], [1, 0.05], [0.86, 0.08], [0.55, 0.07]].map(([a, b]) => new T.Vector2(a * r, b)), 40);
        k.add(dark, tyre, -w * 0.2, low + 0.1, mid);
        k.rod(steel, -w * 0.2, low + 0.1, mid, r * 0.56, 0.1, 'y', 32);
        for (let i = 0; i < 5; i++) k.rod(dark, -w * 0.2 + Math.cos(i * 1.257) * r * 0.32, low + 0.153, mid + Math.sin(i * 1.257) * r * 0.32, r * 0.12, 0.006, 'y', 16);
        k.box(cast, w * 0.34, low + 0.1, mid + 0.02, 0.17, 0.18, 0.24, 0.012);
        for (const e of [-1, 1]) k.rod(e < 0 ? red : steel, w * 0.34, low + 0.2, mid + 0.02 + e * 0.07, 0.012, 0.03, 'y', 12);
        k.rod(steel, 0, low + wall * 0.86, z0 + 0.05, 0.016, w * 1.3, 'x', 14);
        k.box(red, w * 0.34, low + 0.07, z1 - 0.1, 0.24, 0.1, 0.1, 0.02);
      }
    }
    filler = k.end();
    filler.name = 'Behind';
    filler.traverse((o) => o.isMesh && (o.layers.set(1), (o.castShadow = true)));
    filler.position.copy(base).negate();
    body.add(filler);
  }
  function restore() {
    for (const [o, g] of swapped) {
      o.geometry.dispose();
      o.geometry = g;
    }
    swapped.clear();
    filler?.traverse((o) => o.isMesh && o.geometry.dispose());
    filler?.removeFromParent();
    filler = null;
  }
  return {
    // Called with the untouched car standing level; returns true if it must be refitted first.
    prepare(build) {
      const next = JSON.stringify(Object.values(build).filter((q) => typeof q === 'number')) ;
      if (next === last) return false;
      last = next;
      restore();
      return true;
    },
    apply(build, paint) {
      const on = { doors: build.doors === 1, roof: build.roof === 1, trunk: build.trunk === 1 };
      if (!on.doors && !on.roof && !on.trunk) return;
      const list = meshes();
      shape ??= measure(list);
      const { hard, inner, trim } = regions(on);
      for (const o of list) {
        if (!o.visible) continue;
        const kind = soft.test(o.material.name) ? inner : /Trim|Chrome|Windows|Interior/.test(o.material.name) ? [...hard, ...trim] : hard;
        if (!kind.length) continue;
        const g = clip(o, kind);
        if (g) {
          swapped.set(o, o.geometry);
          o.geometry = g;
        }
      }
      fill(on, paint);
    },
    get shape() { return shape; },
    get door() { return shape && door(); },
  };
}
