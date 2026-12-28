import * as T from 'three';

// Simulate a small articulated body only during a moving exit. The head
// drives the camera while each limb inherits momentum from the car.
export function ejection(nav) {
  const offsets = [
    [0, 0.82, 0],
    [0, 1.29, 0],
    [0, 1.58, 0],
    [-0.43, 0.99, 0.07],
    [0.43, 0.99, -0.06],
    [-0.19, 0.15, 0],
    [0.19, 0.15, 0.07],
  ];
  const points = offsets.map((v) => ({
    rest: new T.Vector3(...v),
    p: new T.Vector3(),
    prev: new T.Vector3(),
  }));
  const links = [
    [0, 1],
    [1, 2],
    [1, 3],
    [1, 4],
    [0, 5],
    [0, 6],
    [3, 4],
    [5, 6],
  ].map(([a, b]) => [points[a], points[b], points[a].rest.distanceTo(points[b].rest)]);
  const shift = new T.Vector3(),
    dir = new T.Vector3();
  return {
    launch(origin, yaw, speed) {
      dir.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      for (const point of points) {
        point.p.copy(point.rest).applyAxisAngle(T.Object3D.DEFAULT_UP, yaw).add(origin);
        point.prev.copy(point.p).addScaledVector(dir, (-speed * (0.5 + point.rest.y * 0.16)) / 120);
        point.prev.y -= (1.8 + point.rest.x) / 120;
      }
    },
    step(dt) {
      // Verlet integration with ground friction and obstacle sliding.
      for (const point of points) {
        shift.subVectors(point.p, point.prev);
        const floor = nav.floor(point.p.x, point.p.z) + 0.13;
        shift.multiplyScalar(Math.exp(-(point.p.y <= floor + 0.02 ? 5 : 0.3) * dt));
        point.prev.copy(point.p);
        nav.move(point.p, shift.x, shift.z);
        point.p.y = Math.max(floor, point.p.y + shift.y - 14 * dt * dt);
      }
      // Length constraints keep the head, chest and limb endpoints together.
      for (let pass = 0; pass < 4; pass++)
        for (const [a, b, length] of links) {
          shift.subVectors(b.p, a.p);
          const d = Math.max(0.001, shift.length());
          shift.multiplyScalar((d - length) / (2 * d));
          a.p.add(shift);
          b.p.sub(shift);
        }
      for (const point of points) point.p.y = Math.max(nav.floor(point.p.x, point.p.z) + 0.13, point.p.y);
      return points[2].p;
    },
    tilt() {
      shift.subVectors(points[2].p, points[0].p);
      return Math.atan2(shift.x, Math.max(0.08, shift.y));
    },
  };
}
