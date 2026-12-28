// How a car holds the road at speed. Two axles, each with a tyre that grips
// harder the more it slips until it lets go; weight that moves to the outside
// and to whichever end is loaded; and a body that will go over if it is
// tripped. Everything the player feels as a skid, a spin or a roll comes from
// that, with no scripted events. Angles are positive to the left.
const { abs, atan, atan2, cos, exp, hypot, max, min, sign, sin, sqrt, PI } = Math;
const clamp = (x, a, b) => max(a, min(b, x)), smooth = (x, a, b) => ((x = clamp((x - a) / (b - a), 0, 1)), x * x * (3 - 2 * x));
const G = 9.81, SOFT = 13.6;

// What each car is on the highway. The city keeps its own figures.
// a, b: axles ahead of and behind the centre of mass. tall: height of that mass.
// drive: share of the power at the back. gears: how much of the pull is left as
// the speed climbs, and how long each change takes.
export const road = {
  Audi: { topMph: 127, power: 0.92, a: 1.12, b: 1.46, tall: 0.5, drive: 0.25, pull: [1, 1], shift: 0.2 },
  'Audi R8': { a: 1.5, b: 1.15, tall: 0.42, drive: 0.7, pull: [1, 1], shift: 0.16 },
  Lamborghini: { a: 1.5, b: 1.12, tall: 0.41, drive: 0.72, pull: [0.9, 0.42], shift: 0.36 },
};
// Lateral force of a tyre, as a share of its grip, at a slip angle. It peaks at
// about eight degrees and falls away to three quarters once sliding.
const tyre = (slip) => sin(1.5 * atan(9.5 * slip)) * 1.0;

export function handling() {
  const q = { r: 0, beta: 0, side: 0, roll: 0, rolling: 0, over: false, rest: 0, front: 0, rear: 0, snap: 0, held: 0, lean: 0 };
  let last = 0, wheel = 0;
  return Object.assign(q, {
    reset() {
      Object.assign(q, { r: 0, beta: 0, side: 0, roll: 0, rolling: 0, over: false, rest: 0, front: 0, rear: 0, snap: 0, held: 0, lean: 0 });
      last = wheel = 0;
    },
    // A knock turns the car about its middle.
    strike(turn) {
      q.r += turn;
    },
    /* One step. `c`: spec, half-width w, half-length l, grip. `u`: steer -1..1, hand, gas, brake, ax (what the
       engine and brakes are doing along the car), guide (yaw rate the road itself asks for), assist, calm (stability control). */
    step(dt, m, c, u) {
      const v = hypot(m.v), back = m.v < 0, mu = SOFT * sqrt(c.grip) * u.friction;
      if (q.over) return tumble(dt, m, c);
      let beta = m.course - m.yaw;
      beta = atan2(sin(beta), cos(beta));
      // Walking pace, or reversing: the wheels simply roll where they point.
      if ((v < 7 && abs(beta) < 0.4) || back || v < 1.2) {
        const turn = u.steer * m.v * 0.18 / (1 + abs(m.v) * 0.1);
        q.r = turn + (u.steer ? 0 : u.guide * u.assist);
        q.side = turn * m.v;
        m.yaw += q.r * dt;
        m.course += atan2(sin(m.yaw - m.course), cos(m.yaw - m.course)) * (1 - exp(-12 * dt));
        // Stopped facing the wrong way: roll off from there.
        if (v < 1.2) m.course = m.yaw;
        q.beta = beta * 0.9;
        q.held = 0;
        settle(dt, c);
        return m;
      }
      // --- The wheel. A tap asks for a lane change the tyres can give. Holding it,
      // or throwing it over, winds on more lock than they have.
      const L = c.a + c.b, limit = mu / v, clean = (L * limit * 0.8) / v + 0.075;
      q.held = u.steer && sign(u.steer) === sign(wheel || u.steer) ? q.held + dt : 0;
      const wild = smooth(q.held, 0.32, 0.95) * smooth(v, 24, 46), lock = clean * (0.92 + 0.08 * smooth(q.held, 0, 0.3)) * (1 + (u.calm ? 0 : 2.3) * wild);
      const goal = u.steer * lock, quick = 11 - 3 * smooth(v, 20, 60);
      const was = wheel;
      wheel += (goal - wheel) * (1 - exp(-quick * dt));
      // Hands off, a driver still holds the bend and catches a small slide.
      let steer = wheel;
      const calm = 1 - smooth(abs(beta), 0.12, 0.34);
      if (!u.steer) steer += (u.guide * L / v + clamp((u.guide - q.r) * 0.3, -0.1, 0.1)) * u.assist * calm + beta * 0.55 * calm;
      if (u.calm) steer += beta * 0.8;
      // --- Weight. Braking or lifting loads the nose and lightens the tail.
      const shift = clamp((-u.ax * c.tall) / (L * G), -0.13, u.brake ? 0.09 : 0.17) * (u.calm ? 0.4 : 1), nf = c.b / L + shift, nr = c.a / L - shift;
      // A sudden reversal throws the body across, and the tail goes light for a moment.
      const thrown = u.steer && sign(u.steer) !== sign(q.side) && abs(q.side) > mu * 0.86 ? smooth(v, 26, 52) : 0;
      q.snap = max(q.snap * exp(-1.5 * dt), thrown);
      const vx = v * cos(beta), vy = v * sin(beta), roll = max(3, abs(vx));
      const af = steer - atan2(vy + c.a * q.r, roll) * sign(vx || 1), ar = -atan2(vy - c.b * q.r, roll) * sign(vx || 1);
      // Power and lateral grip come out of the same tyre.
      const spinning = u.gas ? c.drive * clamp(abs(u.ax) / mu, 0, 0.8) * smooth(abs(beta), 0.05, 0.22) * 0.45 + c.drive * wild * 0.42 : 0;
      const fyf = mu * (nf / 1) * tyre(af) * (u.brake ? 0.94 : 1), fyr = mu * nr * tyre(ar) * (u.hand ? 0.42 : 1) * (1 - spinning) * (1 - 0.36 * q.snap * (u.calm ? 0 : 1));
      q.front = abs(af);
      q.rear = abs(ar);
      // Yaw. `yawing` is the square of the radius of gyration.
      const yawing = c.a * c.b * 1.12;
      q.r += ((c.a * fyf * cos(steer) - c.b * fyr) / yawing) * dt;
      q.r *= exp(-0.25 * dt);
      const drag = -fyf * sin(steer), wide = fyf * cos(steer) + fyr;
      const nx = vx + (drag + vy * q.r) * dt, ny = vy + (wide - vx * q.r) * dt;
      // m.v already has the engine and brakes in it; only the tyres' share is new.
      const speed = hypot(nx, ny), next = atan2(ny, nx);
      m.yaw += q.r * dt;
      m.course = m.yaw + next;
      m.v = min(speed, v + 0.02);
      // Sideways rubber scrubs speed off fast.
      if (abs(next) > 0.25) m.v = max(0, m.v - mu * 0.5 * abs(sin(next)) * dt);
      q.beta = next;
      q.side = wide;
      // --- Over it goes. Cornering alone leans a car; sliding broadside, the outside
      // tyres dig in and trip it, a tall one long before a low one.
      const slide = abs(ny), dig = 1 + 1.15 * smooth(slide, 19, 33), tip = abs(wide) * dig * c.tall - (c.w - 0.12) * G;
      if (tip > 0 && slide > 9 && !u.calm) q.lean += (tip / 0.62) * dt;
      else q.lean -= (5 * q.lean + 9 * abs(q.roll)) * dt;
      q.roll = clamp(q.roll + q.lean * sign(wide || 1) * dt * 1, -2, 2);
      if (q.lean < 0) q.roll *= exp(-7 * dt), (q.lean = min(0, q.lean) * exp(-9 * dt));
      if (abs(q.roll) > 0.72) this.flip(sign(q.roll) * (1.6 + v * 0.055));
      return m;
    },
    // Start a roll. Positive goes over to the right: tyres pulling left, body thrown right.
    flip(rate) {
      if (q.over) return;
      q.over = true;
      q.rolling = rate;
      q.rest = 0;
    },
  });
  function settle(dt, c) {
    q.roll *= exp(-7 * dt);
    q.lean = 0;
    q.snap *= exp(-4 * dt);
    wheel = 0;
  }
  // Metal on asphalt: it keeps turning while there is speed to feed it, then
  // drops onto whichever face is nearest.
  function tumble(dt, m, c) {
    const v = abs(m.v), face = PI / 2, near = Math.round(q.roll / face) * face, fed = smooth(v, 7, 24);
    m.v = max(0, v - (5.5 + 3 * (1 - fed)) * dt);
    q.rolling += (sign(q.rolling || 1) * fed * 3.2 - q.rolling * 0.55 + (near - q.roll) * 34 * (1 - fed) - q.rolling * 6 * (1 - fed)) * dt;
    q.roll += q.rolling * dt;
    q.r *= exp(-0.8 * dt);
    m.yaw += q.r * dt;
    q.rest = v < 1 && abs(q.rolling) < 0.4 ? q.rest + dt : 0;
    return m;
  }
}
// How far a tilted body has to be lifted for its lowest corner to touch the road.
export function lift(roll, w, h) {
  const s = sin(roll), c = cos(roll);
  return -min(0, w * s, -w * s, w * s + h * c, -w * s + h * c);
}
