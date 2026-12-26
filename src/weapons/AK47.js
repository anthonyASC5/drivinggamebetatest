import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export function rifle(hand, view = false) {
  const gun = new T.Group();
  hand.add(gun);
  gun.position.set(0, -0.095, 0);
  const sets = [[], [], [], []];
  function box(m, y, z, w, h, l, a = 0) {
    sets[m].push(new T.BoxGeometry(w, h, l).toNonIndexed().rotateX(a).translate(0, y, z));
  }
  if (!view) box(1, 0.067, 0.188, 0.056, 0.091, 0.294, 0.12);
  if (!view) box(0, 0.08, 0.34, 0.061, 0.105, 0.016);
  box(0, 0.095, -0.101, 0.062, 0.105, 0.313);
  box(0, 0.009, 0.018, 0.04, 0.134, 0.049, -0.22);
  box(1, 0.099, -0.357, 0.068, 0.08, 0.214);
  for (let i = 0; i < 6; i++) {
    box(2, 0.105, -0.25 - i * 0.032, 0.071, 0.082, 0.005);
    box(0, 0.04 - i * 0.038, -0.151 - i * i * 0.003, 0.046, 0.055, 0.084, i * 0.14);
    box(2, 0.04 - i * 0.038, -0.151 - i * i * 0.003, 0.048, 0.006, 0.084, i * 0.14);
  }
  for (let i = 0; i < 2; i++)
    sets[0].push(
      new T.CylinderGeometry(0.014, 0.014, i ? 0.34 : 0.25, 12)
        .toNonIndexed()
        .rotateX(Math.PI / 2)
        .translate(0, i ? 0.094 : 0.145, i ? -0.52 : -0.357),
    );
  box(0, 0.142, -0.612, 0.024, 0.112, 0.032);
  box(0, 0.175, -0.18, 0.03, 0.055, 0.032);
  box(2, 0.101, -0.59, 0.042, 0.039, 0.03);
  // Guard ring and paired rear notch blades.
  sets[0].push(new T.TorusGeometry(0.023, 0.003, 8, 32).toNonIndexed().translate(0, 0.207, -0.612));
  for (const sign of [-1, 1]) {
    sets[0].push(new T.BoxGeometry(0.013, 0.014, 0.024).toNonIndexed().translate(sign * 0.014, 0.207, -0.18));
    sets[3].push(new T.BoxGeometry(0.004, 0.003, 0.003).toNonIndexed().translate(sign * 0.012, 0.21, -0.167));
  }
  box(0, 0.204, -0.612, 0.006, 0.016, 0.01);
  box(3, 0.21, -0.606, 0.005, 0.004, 0.003);
  sets.forEach((parts, i) => {
    let o = new T.Mesh(
      mergeGeometries(parts),
      i === 3
        ? new T.MeshBasicMaterial({ color: 0xffdd88 })
        : new T.MeshStandardMaterial({
            color: [0x232832, 0x944419, 0x505663][i],
            roughness: 0.35,
            metalness: i === 1 ? 0.08 : 0.85,
          }),
    );
    o.castShadow = true;
    gun.add(o);
  });
  return gun;
}
