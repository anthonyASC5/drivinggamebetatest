import { ENTRY, JOINED, LANE, OPPOSITE } from './Track.js';

// Readouts for Unlimited Drive, in the city's thin white hand. The dial at the
// lower right is the same one; everything else is drawn here.
export function highwayHud() {
  const $ = (id) => document.getElementById(id), root = $('drive'), feed = $('calls'), cache = new Map();
  const text = (id, v) => {
    if (cache.get(id) === v) return;
    cache.set(id, v);
    $(id).textContent = v;
  };
  const strip = $('strip2'), W = 150, H = 300, REACH = 620;
  let ticks = 0, shownScore = 0;
  function clock(t) {
    return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  }
  return {
    show(on) {
      root.hidden = !on;
    },
    reset() {
      feed.replaceChildren();
      cache.clear();
      shownScore = 0;
    },
    call(name, points, { up = 0, lost = false, side = 0, gap = 9 } = {}) {
      while (feed.children.length > 2) feed.firstChild.remove();
      const e = document.createElement('div');
      e.className = lost ? 'lost' : side < 0 ? 'left' : side > 0 ? 'right' : '';
      e.append(Object.assign(document.createElement('b'), { textContent: name }));
      if (points) e.append(Object.assign(document.createElement('span'), { textContent: '+' + points.toLocaleString() }));
      // How close it was, for the ones worth bragging about.
      if (points && gap < 1.25) e.append(Object.assign(document.createElement('small'), { textContent: Math.max(0.1, gap * 3.281).toFixed(1) + ' ft' })), e.classList.add('close');
      feed.append(e);
      setTimeout(() => e.remove(), 1500);
      if (up) {
        const m = $('times');
        m.classList.remove('bump');
        void m.offsetWidth;
        m.classList.add('bump');
      }
    },
    flash(k) {
      $('jolt').animate([{ opacity: Math.min(0.75, k) }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
    },
    draw(dt, { z, best, scored, track, me, cars, gear, rpm, mph, fps, where }) {
      // Digits run up to the score rather than jumping to it.
      shownScore += (z.score - shownScore) * Math.min(1, dt * 9);
      if (Math.abs(z.score - shownScore) < 1) shownScore = z.score;
      text('speed', Math.round(mph));
      text('shift', gear);
      $('rev').setAttribute('stroke-dasharray', (27 + rpm * 216).toFixed(1) + ' 360');
      if (++ticks % 3) return;
      text('score', scored ? Math.round(shownScore).toLocaleString() : 'Free drive');
      text('best', scored ? 'Best ' + Math.max(best, z.score).toLocaleString() : '');
      const m = z.multiplier();
      $('combo').style.opacity = z.chain ? 1 : 0;
      text('times', m + '×');
      text('chain', z.chain + (z.chain === 1 ? ' pass' : ' passes'));
      $('fuse').style.setProperty('--v', Math.max(0, Math.min(1, z.timer / 6)).toFixed(3));
      text('rate', fps + ' fps');
      text('run', `${(z.metres / 1609.34).toFixed(1)} mi · ${clock(z.time)}`);
      text('run2', `${z.passes} overtakes · ${z.nears} near misses`);
      text('run3', `Top ${Math.round(z.top * 2.237)} mph · Combo ${z.longest}`);
      text('where', where);
      // The road ahead, bent the way it really bends, with everyone on it.
      const p0 = track.at(me.s, 0), x0 = p0.x, z0 = p0.z, c = Math.cos(p0.h), q = Math.sin(p0.h), scale = (H - 46) / REACH;
      const flat = (s, d) => {
        const p = track.at(s, d), dx = p.x - x0, dz = p.z - z0;
        return [W / 2 + (dx * c - dz * q) * scale * 1.6, H - 34 + (dx * q + dz * c) * scale];
      };
      let left = '', right = '';
      for (let s = me.s - 60; s <= me.s + REACH; s += 24) {
        const lanes = track.at(Math.max(0, s)).lanes;
        const a = flat(Math.max(0, s), -1), b = flat(Math.max(0, s), lanes * LANE + 1);
        left += (left ? 'L' : 'M') + a.map((v) => v.toFixed(1)).join(' ');
        right += (right ? 'L' : 'M') + b.map((v) => v.toFixed(1)).join(' ');
      }
      // The way up, while it is still beside us.
      let slip = '';
      for (let s = Math.max(me.s - 40, ENTRY); s < ENTRY + JOINED; s += 16) slip += (slip ? 'L' : 'M') + flat(s, track.entry(s).mid).map((v) => v.toFixed(1)).join(' ');
      let dots = '';
      for (const o of cars) if (o.s > me.s - 60 && o.s < me.s + REACH) {
        const [x, y] = flat(Math.max(0, o.s), o.d);
        dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${o.model.heavy ? 2.6 : 1.9}"/>`;
      }
      const [px, py] = flat(me.s, me.d);
      strip.innerHTML = `<path d="${left}"/><path d="${right}"/>${slip && `<path d="${slip}" stroke-dasharray="5 4"/>`}<g fill="#fff" stroke="none" opacity=".75">${dots}</g><path d="M${px} ${py - 8}l5 12-5-3-5 3z" fill="#fff" stroke="none"/>`;
      // The tightest bend in the next few hundred metres, said in words.
      let k = 0;
      for (let s = 60; s < 420; s += 60) {
        const b = track.at(me.s + s).k;
        if (Math.abs(b) > Math.abs(k)) k = b;
      }
      text('bend', Math.abs(k) < 0.00035 ? 'Straight' : `${k > 0 ? 'Left' : 'Right'} · ${Math.abs(k) > 0.0009 ? 'long bend' : 'gentle'}`);
    },
    clock,
  };
}
