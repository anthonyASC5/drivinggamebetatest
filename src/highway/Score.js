// Points for clean overtakes. A pass is judged once per vehicle: how close the
// two bodies came while alongside, how fast it was, and whether they touched.
// Room between the two bodies decides what a pass is worth. Inside a near miss
// every centimetre closer pays more, up to double at a coat of paint.
export const POINTS = { wide: 50, pass: 100, near: 250, perfect: 500, double: 750, fast: 1000 };
export const TIERS = [[0, 1], [5, 2], [10, 3], [20, 5], [50, 10]];
export const HOLD = 6;
const CLEAN = 2.6, NEAR = 1.25, PERFECT = 0.5, FAST = 49, MIN_SPEED = 19, MIN_GAIN = 4;
export function scoring(onEvent) {
  const z = { score: 0, chain: 0, timer: 0, passes: 0, nears: 0, longest: 0, top: 0, metres: 0, time: 0, enabled: true };
  let sides = [], fraction = 0;
  const tier = () => TIERS.findLastIndex(([n]) => z.chain >= n);
  const multiplier = () => TIERS[tier()][1];
  function add(name, points, gap) {
    const was = multiplier();
    z.chain++;
    z.longest = Math.max(z.longest, z.chain);
    z.timer = HOLD;
    z.score += points * multiplier();
    onEvent({ name, points: points * multiplier(), gap, up: multiplier() > was ? multiplier() : 0 });
  }
  return Object.assign(z, {
    multiplier,
    reset() {
      Object.assign(z, { score: 0, chain: 0, timer: 0, passes: 0, nears: 0, longest: 0, top: 0, metres: 0, time: 0 });
      sides = [];
      fraction = 0;
    },
    // `cars` are the vehicles near the player this step.
    step(dt, me, cars, metres) {
      z.time += dt;
      z.top = Math.max(z.top, me.v);
      z.metres += Math.max(0, metres);
      if (!z.enabled) return;
      if (me.v > 27 && metres > 0) {
        // Distance pays by the metre, and pays better the faster it goes by.
        fraction += metres * 0.1 * Math.min(3, me.v / 27) * multiplier();
        const whole = Math.floor(fraction);
        z.score += whole;
        fraction -= whole;
      }
      for (const c of cars) {
        const along = c.s - me.s, reach = c.l + me.l, gap = Math.abs(c.d - me.d) - c.w - me.w;
        if (along > reach) {
          if (!c.counted) c.beside = false;
          c.ahead = true;
          continue;
        }
        if (Math.abs(along) <= reach) {
          if (!c.beside) {
            c.beside = true;
            c.near = 9;
          }
          c.near = Math.min(c.near, gap);
          continue;
        }
        if (along < -reach && c.ahead && c.beside && !c.counted) {
          // Its nose is behind our tail. One verdict, whatever happens next.
          c.counted = true;
          if (c.touched || me.v < MIN_SPEED || me.v - c.v < MIN_GAIN || c.near > 8 || Math.cos(me.yaw) < 0.6) continue;
          z.passes++;
          const side = Math.sign(c.d - me.d), now = z.time;
          sides = sides.filter((o) => now - o.at < 0.55);
          const twin = sides.find((o) => o.side !== side && !o.used && o.gap + c.near < 3.4);
          sides.push({ at: now, side, gap: c.near, used: !!twin });
          if (twin) twin.used = true;
          const near = c.near < NEAR, closer = 1 + Math.max(0, 1 - Math.max(0, c.near) / NEAR), worth = (n) => Math.round((n * closer) / 10) * 10;
          if (near) z.nears++;
          if (twin) add('DOUBLE CUT', worth(POINTS.double), c.near);
          else if (near && me.v > FAST) add('HIGH SPEED', worth(POINTS.fast), c.near);
          else if (c.near < PERFECT) add('PERFECT CUT', worth(POINTS.perfect), c.near);
          else if (near) add('NEAR MISS', worth(POINTS.near), c.near);
          else if (c.near < CLEAN) add('CLEAN PASS', POINTS.pass, c.near);
          else add('PASS', POINTS.wide, c.near);
          if (near) c.startled = true;
        }
      }
      // Stop overtaking and the chain drains away a step at a time.
      if (z.chain && (z.timer -= dt) <= 0) {
        const t = tier();
        z.chain = t ? TIERS[t - 1][0] : 0;
        z.timer = z.chain ? 1.6 : 0;
        if (t) onEvent({ name: z.chain ? 'COMBO FADING' : 'COMBO LOST', points: 0, lost: true });
      }
    },
    crash(hard) {
      if (!z.enabled || !z.chain) return;
      const t = tier();
      z.chain = hard || !t ? 0 : TIERS[t - 1][0];
      z.timer = z.chain ? HOLD : 0;
      onEvent({ name: z.chain ? 'COMBO REDUCED' : 'COMBO LOST', points: 0, lost: true });
    },
  });
}
