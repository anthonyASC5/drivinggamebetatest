// Standard Gamepad mapping places DualShock face buttons at indices 0–3.
export function controller(canvas, game, menu, keys, panel, keyboard = new Set()) {
  const held = new Set();
  let last = [],
    lastHit = 0,
    lastHurt = 0;
  function clear() {
    for (const k of held) if (!keyboard.has(k)) keys.delete(k);
    held.clear();
  }
  function hold(k, on) {
    if (on) {
      keys.add(k);
      held.add(k);
    }
  }
  function mouse(type, button) {
    canvas.dispatchEvent(new MouseEvent(type, { button, bubbles: true }));
  }
  function pulse(pad, strong, weak, duration) {
    pad.vibrationActuator
      ?.playEffect?.('dual-rumble', {
        strongMagnitude: strong,
        weakMagnitude: weak,
        duration,
        startDelay: 0,
      })
      ?.catch(() => {});
  }
  return (dt) => {
    const pad = Array.from(navigator.getGamepads?.() ?? []).find((p) => p?.mapping === 'standard');
    clear();
    if (!pad) {
      if (last[7]) mouse('mouseup', 0);
      if (last[6]) mouse('mouseup', 2);
      last = [];
      return;
    }
    const b = pad.buttons.map((v) => v.pressed),
      edge = (i) => b[i] && !last[i];
    if (menu.screen) {
      if (edge(12)) menu.key('ArrowUp');
      if (edge(13)) menu.key('ArrowDown');
      if (edge(14)) menu.key('ArrowLeft');
      if (edge(15)) menu.key('ArrowRight');
      if (edge(0)) menu.key('Enter');
      if (edge(1)) menu.key('Escape');
    } else if (panel.hidden) {
      const driving = game.g.mode === 'DRIVING';
      const axis = (i) => (Math.abs(pad.axes[i] || 0) > 0.16 ? pad.axes[i] : 0);
      hold('KeyA', axis(0) < -0.2);
      hold('KeyD', axis(0) > 0.2);
      hold('KeyW', driving ? b[7] : axis(1) < -0.2);
      hold('KeyS', driving ? b[6] : axis(1) > 0.2);
      hold(driving ? 'Space' : 'ShiftLeft', b[10]);
      if (driving) hold('ShiftLeft', b[4]);
      game.stick(axis(2) * dt, axis(3) * dt);
      if (edge(2)) game.command('KeyX');
      if (!b[2] && last[2]) game.lift('KeyX');
      if (edge(0)) game.command('Space');
      if (edge(3)) game.command('KeyR');
      if (edge(11)) game.command('KeyH');
      if (edge(8)) menu.key('KeyI');
      if (edge(9)) menu.key('KeyM');
      if (edge(17)) menu.key('Escape');
      for (const [i, key] of [
        [12, 'Digit1'],
        [13, 'Digit2'],
        [14, 'PreviousWeapon'],
        [15, 'NextWeapon'],
      ])
        if (edge(i)) game.command(key);
      if (!driving) {
        if (edge(7)) {
          mouse('mousedown', 0);
          pulse(pad, 0.2, 0.5, 65);
        }
        if (edge(6)) mouse('mousedown', 2);
      }
      if (!b[7] && last[7]) mouse('mouseup', 0);
      if (!b[6] && last[6]) mouse('mouseup', 2);
      if (game.g.hit > lastHit || game.g.hurt > lastHurt) pulse(pad, 0.68, 0.3, 140);
      lastHit = game.g.hit;
      lastHurt = game.g.hurt;
    }
    last = b;
  };
}
