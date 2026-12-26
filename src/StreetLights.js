import * as T from 'three';

// Pool actual light sources near the player. Distant lamp pools are baked
// analytically into the pavement. Faulty bulbs also modulate the fog pass.
export function streetLights(scene, lit) {
  const lamps = [],
    power = [];
  const bulbs = [lit(4.9, 2.81, 1.35), lit(3.1, 3.23, 3.4), lit(4.9, 2.81, 1.35), lit(3.1, 3.23, 3.4)];
  const pool = Array.from({ length: 6 }, () => {
    const l = new T.PointLight(0xffc88a, 0, 22, 2);
    scene.add(l);
    return l;
  });
  const shafts = pool.map(() => new T.Vector4());
  function register(x, y, z) {
    const i = lamps.length;
    const kind = (i % 7 === 1 || i % 11 === 4 || (z === 92 && x === 8.4) ? 2 : 0) + (i % 3 === 0 ? 1 : 0);
    lamps.push({ p: new T.Vector3(x, y - 0.17, z), kind });
    return bulbs[kind];
  }
  function fixture(light) {
    lamps.push({ p: light.position, light, kind: 0 });
  }
  function update(target, t, day) {
    power[0] = power[1] = 1;
    power[2] = t % 5.9 < 0.61 ? 0.08 + 0.92 * Math.pow(Math.sin(t * 45 + 1.1), 4) : 1;
    power[3] = (t + 2.7) % 7.8 < 0.81 ? 0.04 + 0.96 * Math.pow(Math.cos(t * 32), 2) : 1;
    bulbs[2].color.copy(bulbs[0].color).multiplyScalar(power[2]);
    bulbs[3].color.copy(bulbs[1].color).multiplyScalar(power[3]);
    for (const lamp of lamps) {
      lamp.range = lamp.p.distanceToSquared(target);
      // A nearby street remains illuminated when another fixture is just
      // behind the wall. Give short-range sources a smaller region of influence.
      if (lamp.light) lamp.range *= 1.45;
    }
    lamps.sort((a, b) => a.range - b.range);
    const limit = lamps[pool.length].range;
    for (let i = 0; i < pool.length; i++) {
      const { p, kind, range, light } = lamps[i],
        l = pool[i];
      const fade = T.MathUtils.smoothstep(limit - range, 0, 95);
      const amount = day ? 0 : power[kind] * fade;
      l.position.copy(p);
      if (light) {
        l.color.copy(light.color);
        l.distance = light.distance;
        l.intensity = light.intensity * fade;
        shafts[i].set(p.x, p.y, p.z, (light.intensity * fade) / 175);
        continue;
      }
      l.distance = 23;
      l.color.set(kind % 2 ? 0xedefff : 0xffc483);
      l.intensity = (p.y > 7 ? 186 : 57) * amount;
      shafts[i].set(p.x, p.y, p.z, amount * (kind % 2 ? -1 : 1));
    }
  }
  return { register, update, shafts, fixture };
}
