import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function desertEagle(hand) {
  const gun = new T.Group();
  hand.add(gun);
  gun.position.set(0, -0.085, 0);
  const steel = [],
    black = [];
  function bar(parts, x, y, z, w, h, d, tilt = 0) {
    parts.push(new T.BoxGeometry(w, h, d).toNonIndexed().rotateX(tilt).translate(x, y, z));
  }
  bar(black, 0, 0.008, 0.006, 0.046, 0.14, 0.067, -0.22);
  bar(steel, 0, 0.068, -0.065, 0.048, 0.037, 0.196);
  bar(steel, 0, 0.102, -0.029, 0.055, 0.045, 0.165);
  steel.push(
    new T.CylinderGeometry(0.029, 0.029, 0.152, 8)
      .toNonIndexed()
      .rotateX(Math.PI / 2)
      .translate(0, 0.103, -0.185),
  );
  bar(steel, 0, 0.134, -0.18, 0.031, 0.012, 0.161);
  bar(black, 0, 0.144, -0.245, 0.012, 0.018, 0.016);
  bar(black, 0, 0.133, 0.038, 0.05, 0.016, 0.018);
  bar(black, 0, 0.103, -0.262, 0.024, 0.024, 0.003);
  bar(black, 0, -0.059, 0.021, 0.052, 0.014, 0.075, -0.2);
  bar(steel, 0, 0.015, -0.059, 0.014, 0.01, 0.071);
  bar(steel, 0, 0.035, -0.089, 0.014, 0.043, 0.01);
  for (let i = 0; i < 7; i++) bar(black, 0, 0.1, 0.03 - i * 0.009, 0.056, 0.033, 0.003, 0.14);
  for (const parts of [steel, black]) {
    const mesh = new T.Mesh(
      mergeGeometries(parts),
      new T.MeshStandardMaterial({
        color: parts === steel ? 0xe6ecf1 : 0x13151a,
        metalness: parts === steel ? 0.78 : 0.25,
        roughness: 0.29,
      }),
    );
    gun.add(mesh);
  }
  const dots = [];
  for (const sign of [-1, 1]) {
    gun.add(
      new T.Mesh(
        new T.BoxGeometry(0.016, 0.014, 0.017).translate(sign * 0.016, 0.147, 0.038),
        gun.children[1].material,
      ),
    );
    bar(dots, sign * 0.013, 0.15, 0.047, 0.004, 0.004, 0.002);
  }
  bar(dots, 0, 0.15, -0.236, 0.006, 0.006, 0.002);
  gun.add(new T.Mesh(mergeGeometries(dots), new T.MeshBasicMaterial({ color: 0xbfffa2 })));
  gun.visible = false;
  return gun;
}
