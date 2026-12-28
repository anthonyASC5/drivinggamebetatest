// Score a continuous slide, then bank once the tires have held grip for a moment.
export function driftChain() {
  let points = 0,
    settled = 0,
    duration = 0;
  function clear() {
    points = settled = duration = 0;
  }
  return {
    clear,
    update(dt, state, g, say) {
      if (state.hit) {
        if (points >= 1) say('Drift lost');
        clear();
        return;
      }
      const mph = state.speed * 2.236936;
      const angle = Math.abs(state.slipAngle);
      if (mph >= 16 && angle > 0.2 && angle < 1.4) {
        const multiplier = Math.min(5, 1 + Math.floor(mph / 20));
        points += dt * angle * 32 * multiplier;
        duration += dt;
        settled = 0;
        g.prompt = 'Drift ×' + multiplier + ' · ' + Math.floor(points);
      } else if (points && (settled += dt) >= 0.7) {
        if (duration >= 0.35) {
          const coins = Math.floor(points);
          g.coins += coins;
          say('Clean drift · +' + coins + ' coins');
        }
        clear();
      }
    },
  };
}
