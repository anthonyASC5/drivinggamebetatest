import * as T from 'three';

// Position-based cloth. Each sheet is a Verlet grid with stretch, shear and
// bend constraints, gusting wind, and sphere colliders for whoever walks by.
export function fabrics(scene) {
  const sheets = [],
    spheres = [],
    wind = new T.Vector3(),
    a = new T.Vector3(),
    normal = new T.Vector3(),
    e1 = new T.Vector3(),
    e2 = new T.Vector3();
  const STEP = 1 / 60;
  let clock = 0,
    spare = 0;
  function weave(tint, stripe) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = tint;
    g.fillRect(0, 0, 256, 512);
    if (stripe) stripe(g);
    // Stains and frayed threads, then holes and a torn hem in the alpha.
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(${10 + Math.random() * 30},${8 + Math.random() * 14},6,${Math.random() * 0.2})`;
      g.beginPath();
      g.ellipse(Math.random() * 256, Math.random() * 512, 6 + Math.random() * 50, 6 + Math.random() * 80, Math.random() * 3, 0, 7);
      g.fill();
    }
    g.globalAlpha = 0.09;
    for (let y = 0; y < 512; y += 2) {
      g.fillStyle = y % 4 ? '#000' : '#fff';
      g.fillRect(0, y, 256, 1);
    }
    for (let x = 0; x < 256; x += 2) {
      g.fillStyle = x % 4 ? '#000' : '#fff';
      g.fillRect(x, 0, 1, 512);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.moveTo(0, 512);
    for (let x = 0; x <= 256; x += 8) g.lineTo(x, 512 - 14 - Math.random() * 54 - 40 * Math.pow(Math.abs(Math.sin(x * 0.051)), 3));
    g.lineTo(256, 512);
    g.fill();
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.ellipse(20 + Math.random() * 216, 180 + Math.random() * 300, 3 + Math.random() * 9, 6 + Math.random() * 24, Math.random(), 0, 7);
      g.fill();
    }
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }
  // `anchor(u, v, out)` places a point at rest. `pinned(i, j)` holds it there;
  // a sheet with `live` re-reads its anchors every step to follow a bone.
  function sheet({ width, height, cols = 10, rows = 14, anchor, pinned, tint = '#5b1512', art, live = false, weight = 1, material, layer = 1, reach = 70 }) {
    const count = (cols + 1) * (rows + 1),
      geometry = new T.PlaneGeometry(1, 1, cols, rows),
      position = geometry.attributes.position,
      p = new Float32Array(count * 3),
      prev = new Float32Array(count * 3),
      held = [],
      links = [];
    const at = (i, j) => i + j * (cols + 1);
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        anchor(i / cols, j / rows, a);
        a.toArray(p, at(i, j) * 3);
        a.toArray(prev, at(i, j) * 3);
        if (pinned(i, j, cols, rows)) held.push([at(i, j), i / cols, j / rows]);
      }
    const w = width / cols,
      h = height / rows;
    const link = (i, j, k, l, d, s) => k >= 0 && k <= cols && l <= rows && links.push([at(i, j) * 3, at(k, l) * 3, d, s]);
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        link(i, j, i + 1, j, w, 1);
        link(i, j, i, j + 1, h, 1);
        link(i, j, i + 1, j + 1, Math.hypot(w, h), 0.5);
        link(i, j, i - 1, j + 1, Math.hypot(w, h), 0.5);
        link(i, j, i + 2, j, w * 2, 0.12);
        link(i, j, i, j + 2, h * 2, 0.12);
      }
    const free = new Uint8Array(count).fill(1);
    for (const [k] of held) free[k] = 0;
    const mesh = new T.Mesh(
      geometry,
      material ?? new T.MeshPhysicalMaterial({ map: weave(tint, art), alphaTest: 0.5, side: T.DoubleSide, roughness: 0.92, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new T.Color(tint).lerp(new T.Color(1, 1, 1), 0.3) }),
    );
    mesh.layers.set(layer);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    scene.add(mesh);
    const s = { mesh, p, prev, held, links, free, count, cols, rows, anchor, live, weight, geometry, position, reach, centre: new T.Vector3(p[0], p[1], p[2]) };
    // Settle before the first frame so nothing drops into place on screen.
    s.settle = () => {
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= cols; i++) {
          anchor(i / cols, j / rows, a);
          a.toArray(p, at(i, j) * 3);
          a.toArray(prev, at(i, j) * 3);
        }
      for (let i = 0; i < 40; i++) advance(s);
      present(s);
    };
    sheets.push(s);
    s.settle();
    return s;
  }
  function advance(s) {
    const { p, prev, free, links, held, count, cols } = s;
    if (s.live) {
      for (const [k, u, v] of held) {
        s.anchor(u, v, a);
        a.toArray(p, k * 3);
        a.toArray(prev, k * 3);
      }
      s.centre.set(p[0], p[1], p[2]);
    }
    const drag = 0.985,
      g = -9.8 * STEP * STEP * s.weight;
    for (let k = 0; k < count; k++) {
      if (!free[k]) continue;
      const i = k * 3,
        x = p[i],
        y = p[i + 1],
        z = p[i + 2];
      // Pressure depends on how squarely each cell faces the gust.
      const l = (k % (cols + 1) ? k - 1 : k + 1) * 3,
        t = (k > cols ? k - cols - 1 : k + cols + 1) * 3;
      e1.set(p[l] - x, p[l + 1] - y, p[l + 2] - z);
      e2.set(p[t] - x, p[t + 1] - y, p[t + 2] - z);
      normal.crossVectors(e1, e2).normalize();
      const swirl = Math.sin(clock * 2.3 + x * 0.9 + y * 1.4) * 0.5 + Math.sin(clock * 5.1 + z * 1.7 - y) * 0.3;
      const push = normal.dot(wind) * (1 + swirl) * STEP * STEP * 1.5;
      p[i] += (x - prev[i]) * drag + normal.x * push;
      p[i + 1] += (y - prev[i + 1]) * drag + normal.y * push + g;
      p[i + 2] += (z - prev[i + 2]) * drag + normal.z * push;
      prev[i] = x;
      prev[i + 1] = y;
      prev[i + 2] = z;
    }
    for (let pass = 0; pass < 4; pass++) {
      for (const [i, j, rest, stiff] of links) {
        const x = p[j] - p[i],
          y = p[j + 1] - p[i + 1],
          z = p[j + 2] - p[i + 2],
          d = Math.sqrt(x * x + y * y + z * z) || 1e-5;
        const fi = free[i / 3],
          fj = free[j / 3];
        if (!(fi + fj)) continue;
        const k = (((d - rest) / d) * stiff) / (fi + fj);
        if (fi) { p[i] += x * k; p[i + 1] += y * k; p[i + 2] += z * k; }
        if (fj) { p[j] -= x * k; p[j + 1] -= y * k; p[j + 2] -= z * k; }
      }
      for (const b of spheres) {
        if (b.p.distanceToSquared(s.centre) > 36) continue;
        for (let k = 0; k < count; k++) {
          if (!free[k]) continue;
          const i = k * 3,
            x = p[i] - b.p.x,
            y = p[i + 1] - b.p.y,
            z = p[i + 2] - b.p.z,
            d = Math.sqrt(x * x + y * y + z * z);
          if (d >= b.r || d < 1e-5) continue;
          const f = b.r / d;
          p[i] = b.p.x + x * f;
          p[i + 1] = b.p.y + y * f;
          p[i + 2] = b.p.z + z * f;
        }
      }
    }
  }
  function present(s) {
    s.position.array.set(s.p);
    s.position.needsUpdate = true;
    s.geometry.computeVertexNormals();
  }
  return {
    sheet,
    collider(r) {
      const b = { p: new T.Vector3(0, -99, 0), r };
      spheres.push(b);
      return b;
    },
    step(dt, eye, strength = 7) {
      spare = Math.min(spare + dt, STEP * 3);
      while (spare >= STEP) {
        spare -= STEP;
        clock += STEP;
        const gust = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(clock * 0.61 + Math.sin(clock * 0.23) * 2), 2);
        wind.set(0.8, 0.06, 0.55 + 0.4 * Math.sin(clock * 0.37)).multiplyScalar(strength * gust * 1.5);
        for (const s of sheets) if (s.active && !s.off) advance(s);
      }
      for (const s of sheets) {
        s.active = !s.off && s.centre.distanceToSquared(eye) < s.reach * s.reach;
        s.mesh.visible = s.active;
        if (s.active) present(s);
      }
    },
  };
}
