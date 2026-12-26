export function combatHUD() {
  const $ = (id) => document.getElementById(id);
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div id="combat">
 <div id="blood"></div><div id="stats"></div><div id="hp">✚ <b></b><meter min="0" max="100"></meter></div>
 <div id="ammo"><strong>AK-47</strong><div><b></b> / <span></span></div><small></small></div>
 <div id="reticle">+</div><div id="hint"></div></div><div id="notice"></div>`,
  );
  const dots = Array.from({ length: 40 }, () => {
    let o = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    o.setAttribute('r', 5);
    o.setAttribute('fill', '#ff453e');
    $('streets').append(o);
    return o;
  });
  let lastUpdate = 0,
    wasDriving = false;
  return (g, z, near) => {
    const driving = g.mode === 'DRIVING',
      dead = g.mode === 'DEAD';
    $('combat').hidden = driving;
    $('dial').style.display = driving ? '' : 'none';
    $('tips').style.display = driving ? '' : 'none';
    $('notice').textContent = dead
      ? 'YOU DIED   ·   R  Restart'
      : g.message > 0
        ? 'Slow below 5 km/h to exit'
        : near && g.mode === 'ON_FOOT'
          ? 'X   ·   Enter vehicle'
          : '';
    const now = performance.now();
    const refreshDots = wasDriving !== driving || now - lastUpdate > 80;
    wasDriving = driving;
    if (refreshDots) lastUpdate = now;
    let n = 0;
    z.forEach((a, i) => {
      const alive = a.active && a.hp > 0;
      if (alive) n++;
      if (!refreshDots) return;
      const dot = dots[i];
      dot.style.display = alive && (driving || a.p.distanceTo(g.p) < 60) ? '' : 'none';
      dot.setAttribute('cx', a.p.x);
      dot.setAttribute('cy', a.p.z);
    });
    if (driving) return;
    $('stats').textContent = g.kills + '  KILLS    /    ' + n + '  INFECTED';
    $('blood').style.opacity = g.hurt * 2;
    $('hp').querySelector('meter').value = g.hp;
    $('hp').querySelector('b').textContent = g.hp;
    $('ammo').querySelector('strong').textContent = g.weapon;
    $('ammo').querySelector('b').textContent = g.mag;
    $('ammo').querySelector('span').textContent = g.reserve;
    $('ammo').querySelector('small').textContent =
      g.reload > 0
        ? 'RELOADING'
        : g.mag
          ? g.weapon === 'AK-47'
            ? 'AUTO'
            : 'SEMI'
          : g.reserve
            ? 'R   RELOAD'
            : 'EMPTY';
    $('reticle').textContent = dead ? '' : g.hit > 0 ? '×' : g.mode === 'AIMING' ? '' : '+';
    $('reticle').style.color = g.hit > 0 ? '#ff4338' : 'white';
    $('reticle').style.fontSize = (g.hit > 0 ? 36 : g.mode === 'AIMING' ? 19 : g.moving ? 34 : 26) + 'px';
    $('hint').textContent = dead ? '' : 'RMB  Iron sights    1 / 2  Weapons    R  Reload    M  Map';
  };
}
