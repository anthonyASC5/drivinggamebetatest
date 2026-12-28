// Keeps what is drawn on the maps apart. Places stand where they really are;
// only their icons (small map) and names (large map) make room for each other.

// Push icons away from one another until none are closer than `gap`, drifting
// no further than they must. Positions are in the map's own drawn units.
export function spread(points, gap, rounds = 40) {
  const out = points.map(([x, y]) => [x, y]);
  for (let n = 0; n < rounds; n++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      let dx = out[j][0] - out[i][0], dy = out[j][1] - out[i][1], d = Math.hypot(dx, dy);
      if (d >= gap - 0.05) continue;
      if (d < 0.01) (dx = 1), (dy = 0), (d = 1);
      const push = (gap - Math.min(d, gap)) / 2 / d;
      out[i][0] -= dx * push;
      out[i][1] -= dy * push;
      out[j][0] += dx * push;
      out[j][1] += dy * push;
      moved = true;
    }
    if (!moved) break;
  }
  return out;
}

const hits = (a, b, pad = 3) => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;
function through(line, box) {
  // Sampled is plenty: leaders are short.
  for (let i = 1; i < 16; i++) {
    const x = line[0] + ((line[2] - line[0]) * i) / 16, y = line[1] + ((line[3] - line[1]) * i) / 16;
    if (x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1) return true;
  }
  return false;
}
// Find each name a clear spot, close by if possible and on a leader line if not.
// `items` carry x, y, r and lines of text; `bounds` is the visible map.
export function label(items, bounds, { size = 13, wide = 7.1, avoid = [] } = {}) {
  const icons = [...items, ...avoid].map((o) => ({ x0: o.x - o.r, x1: o.x + o.r, y0: o.y - o.r, y1: o.y + o.r })), done = [], leaders = [];
  // The most crowded choose first.
  const near = (o) => items.reduce((n, q) => n + (q !== o && Math.hypot(q.x - o.x, q.y - o.y) < 110), 0);
  const order = items.map((o, i) => [o, i]).sort((a, b) => near(b[0]) - near(a[0]));
  const out = [];
  for (const [o, i] of order) {
    const w = Math.max(...o.lines.map((s) => s.length)) * wide, h = o.lines.length * (size + 3), options = [];
    for (const far of [0, 16, 32, 50, 70, 92]) for (let a = 0; a < 16; a++) {
      const c = Math.cos((a / 16) * Math.PI * 2), s = Math.sin((a / 16) * Math.PI * 2), side = Math.abs(c) < 0.3 ? 0 : Math.sign(c), reach = o.r + 5 + far;
      const x = o.x + c * reach, y = o.y + s * reach, x0 = side > 0 ? x : side < 0 ? x - w : x - w / 2, y0 = side ? y - h / 2 : s > 0 ? y : y - h, box = { x0, x1: x0 + w, y0, y1: y0 + h };
      const line = [o.x + c * o.r, o.y + s * o.r, x - c * 2, y - s * 2];
      let cost = far * 1.1 + (side ? 0 : 3) + (a % 4 ? 5 : 0);
      if (box.x0 < bounds.x0 || box.x1 > bounds.x1 || box.y0 < bounds.y0 || box.y1 > bounds.y1) cost += 900;
      icons.forEach((q, j) => { if (hits(box, q, j === i ? 0 : 3)) cost += 500; if (far && j !== i && through(line, q)) cost += 300; });
      for (const q of done) { if (hits(box, q)) cost += 500; if (far && through(line, q)) cost += 300; }
      for (const l of leaders) if (through(l, box)) cost += 300;
      options.push({ cost, box, line: far ? line : null, x: side > 0 ? box.x0 : side < 0 ? box.x1 : (box.x0 + box.x1) / 2, y: y0 + size, anchor: side > 0 ? 'start' : side < 0 ? 'end' : 'middle' });
    }
    const best = options.reduce((m, q) => (q.cost < m.cost ? q : m));
    done.push(best.box);
    if (best.line) leaders.push(best.line);
    out[i] = best;
  }
  return out;
}

// The small map's icons: always the same size on screen, whatever the zoom.
export function mini(root) {
  let nodes = [], points = [], shifts = [], at = 0;
  return {
    set(list, picture) {
      root.replaceChildren(...list.map((o) => {
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.innerHTML = picture(o, 9);
        return g;
      }));
      nodes = [...root.children];
      points = list.map((o) => [o.x, o.z]);
      at = 0;
    },
    draw(x, z, scale) {
      // How icons part depends only on the zoom, so it is worked out rarely.
      if (Math.abs(scale - at) > 0.004) {
        at = scale;
        const flat = points.map(([a, b]) => [a * scale, b * scale]);
        shifts = spread(flat, 21).map(([a, b], i) => [a - flat[i][0], b - flat[i][1]]);
      }
      nodes.forEach((g, i) => {
        const a = (points[i][0] - x) * scale + shifts[i][0], b = (points[i][1] - z) * scale + shifts[i][1];
        const d = Math.hypot(a, b), shown = d < 112;
        if ((g.style.display === 'none') === shown) g.style.display = shown ? '' : 'none';
        if (!shown) return;
        // Fade under the arrow when standing on the spot itself.
        g.style.opacity = d < 14 ? 0.3 : 1;
        g.setAttribute('transform', `translate(${a.toFixed(1)} ${b.toFixed(1)})`);
      });
    },
  };
}
