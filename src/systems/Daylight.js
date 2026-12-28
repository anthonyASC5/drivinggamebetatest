import * as T from 'three';

// Ten minutes of night, then six of day. Each fades into the other, and the
// changeover is centred on the boundary so the lengths stay as stated.
export const NIGHT = 600, DAY = 360;
const FADE = 25, SPAN = NIGHT + DAY;
export function daylight() {
  let t = FADE;
  const ramp = (at) => T.MathUtils.smoothstep(t, at - FADE, at + FADE);
  const level = () => (t < FADE ? 1 - T.MathUtils.smoothstep(t + SPAN, SPAN - FADE, SPAN + FADE) : ramp(NIGHT) - ramp(SPAN));
  return {
    // 0 is the dead of night and 1 is full daylight.
    get level() {
      return level();
    },
    get time() {
      return t;
    },
    set time(v) {
      t = ((v % SPAN) + SPAN) % SPAN;
    },
    // Whole minutes and seconds until the next change, for the map.
    get label() {
      const day = t >= NIGHT, left = Math.ceil(day ? SPAN - t : NIGHT - t);
      return `${day ? 'Day' : 'Night'} · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} to ${day ? 'nightfall' : 'dawn'}`;
    },
    // Returns 'dawn' or 'dusk' on the step that crosses into it.
    step(dt) {
      const was = t;
      t += dt;
      if (was < NIGHT && t >= NIGHT) return 'dawn';
      if (t < SPAN) return null;
      t -= SPAN;
      return 'dusk';
    },
    reset() {
      t = FADE;
    },
  };
}
