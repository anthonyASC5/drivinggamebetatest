import { melee } from '../weapons/Catalog.js';
import { CAP } from '../zombies/ZombieManager.js';
export function combatHUD() {
  const $ = (id) => document.getElementById(id);
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div id="combat">
 <div id="blood"></div><div id="stats"></div><div id="hp"><b></b><i></i></div>
 <div id="ammo"><small></small><div><b></b> <span></span></div></div>
 <div id="hint"></div></div><div id="notice"></div>`,
  );
  const dots = Array.from({ length: CAP }, () => {
    const o = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    o.setAttribute('r', 4);
    o.setAttribute('fill', '#ff5a50');
    o.style.display = 'none';
    $('streets').append(o);
    return o;
  });
  const [health, bar] = $('hp').children,
    [weapon, rounds] = $('ammo').children,
    [mag, reserve] = rounds.children;
  // Write to the page only when a value changes.
  const text = (o, v) => o.textContent !== String(v) && (o.textContent = v);
  let lastUpdate = 0,
    wasDriving = false,
    lastMarker = 0,
    fresh = 0,
    held = '';
  return (g, z, near, owned) => {
    const driving = g.mode === 'DRIVING',
      now = performance.now();
    if (document.body.dataset.mode !== g.mode) document.body.dataset.mode = g.mode;
    $('combat').hidden = driving || ['AWAKENING', 'WAKING', 'AMBUSH', 'SCENE', 'CUTSCENE', 'PASSENGER'].includes(g.mode);
    $('dial').hidden = $('tips').hidden = !driving;
    // Restart the marker animation for every confirmed kill.
    if (g.marker > lastMarker) {
      const m = $('marker');
      m.className = '';
      void m.offsetWidth;
      m.className = g.marks > 1 ? 'two' : 'one';
    }
    lastMarker = g.marker;
    text(
      $('notice'),
      g.message > 0 ? g.caption : g.prompt || (near && g.mode === 'ON_FOOT' ? 'X · Enter vehicle' : ''),
    );
    const refreshDots = wasDriving !== driving || now - lastUpdate > 80;
    if (wasDriving && !driving) fresh = now;
    wasDriving = driving;
    if (refreshDots) {
      lastUpdate = now;
      dots.forEach((dot, i) => {
        const a = z[i],
          show = a?.active && a.hp > 0 && (driving || a.p.distanceTo(g.p) < (g.indoors ? 14 : 60));
        dot.style.display = show ? '' : 'none';
        if (!show) return;
        dot.setAttribute('cx', a.p.x);
        dot.setAttribute('cy', a.p.z);
      });
    }
    if (driving) return;
    text($('stats'), g.coins.toLocaleString() + (g.coins === 1 ? ' coin' : ' coins') + '  ·  ' + g.kills + (g.kills === 1 ? ' kill' : ' kills'));
    $('blood').style.opacity = Math.min(1, g.hurt * 2 + Math.max(0, 0.35 - g.hp / 100));
    text(health, Math.ceil(g.hp) + (g.armor ? '  +' + g.armor : ''));
    bar.style.setProperty('--v', g.hp / 100);
    rounds.hidden = melee(g.weapon);
    text(weapon, g.reload > 0 ? 'Reloading' : g.weapon);
    text(mag, g.mag);
    text(reserve, g.reserve);
    // Reminders appear when something changes, then get out of the way.
    if (held !== g.weapon + owned.size) {
      held = g.weapon + owned.size;
      fresh = now;
    }
    $('hint').style.opacity = now - fresh < 7000 ? 1 : 0;
    text($('hint'), (owned.size > 5 ? 'Scroll  Change weapon     I  Inventory' : [...owned].map((name, i) => i + 1 + ' ' + name).join('     ')) + (owned.size > 1 ? '' : '     Right click  Aim     H  Inspect     I  Inventory     Esc  Pause'));
  };
}
