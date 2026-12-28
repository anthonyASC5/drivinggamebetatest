import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasMap } from '../world.js';
import { batch } from './Suite.js';

// Batch the masonry, fluted ironwork and window grilles by finish.
export function shopfront(root) {
  const parts = new Map();
  function add(color, geometry, x, y, z) {
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color).push(geometry.translate(x, y, z));
  }
  function block(color, x, y, z, w, h, d) {
    add(color, new T.BoxGeometry(w, h, d), x, y, z);
  }
  const iron = 0x364044,
    bronze = 0x9c7650;
  block(0x373531, 0, 1.75, -0.36, 5.9, 3.5, 0.58);
  for (let row = 0; row < 22; row++) {
    for (let col = 0; col < 16; col++) {
      const x = (col - 7.5) * 0.36 + (row % 2) * 0.12,
        y = row * 0.15 + 0.075;
      if (y < 2.55 && Math.abs(x) < 2.55 && (Math.abs(x) < 0.67 || (Math.abs(x) > 0.87 && y > 0.55)))
        continue;
      block([0x795447, 0x654841, 0x885b49][(row * 7 + col * 5) % 3], x, y, -0.048, 0.347, 0.137, 0.12);
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 1.72;
    block(iron, x, 1.52, 0, 1.66, 1.99, 0.13);
    block(0x517075, x, 1.52, 0.08, 1.52, 1.82, 0.045);
    // A ribbed half-round canopy projects a curved silhouette above each bay.
    const canopy = new T.CylinderGeometry(0.45, 0.45, 1.9, 64, 1, true, 0, Math.PI / 2);
    canopy.rotateZ(Math.PI / 2);
    add(0x40534f, canopy, x, 2.49, 0.1);
    for (let rib = 0; rib < 8; rib++) {
      const arc = new T.TorusGeometry(0.45, 0.012, 12, 48, Math.PI / 2).rotateY(-Math.PI / 2);
      add(bronze, arc, x - 0.89 + rib * 0.254, 2.49, 0.1);
    }
    const bulb = new T.Mesh(new T.SphereGeometry(0.07, 32, 16), new T.MeshBasicMaterial({ color: 0xffd49a }));
    bulb.position.set(x, 2.49, 0.42);
    root.add(bulb);
    for (let i = -3; i <= 3; i++) {
      add(bronze, new T.CylinderGeometry(0.017, 0.017, 1.85, 16), x + i * 0.21, 1.52, 0.15);
    }
    for (let i = 0; i < 4; i++) block(iron, x, 0.8 + i * 0.47, 0.16, 1.55, 0.025, 0.045);
    block(bronze, x, 0.54, 0.12, 1.87, 0.13, 0.35);
  }
  for (const x of [-2.76, -0.76, 0.76, 2.76]) {
    add(
      iron,
      new T.LatheGeometry(
        [
          [0.17, 0],
          [0.17, 0.14],
          [0.12, 0.21],
          [0.09, 0.31],
          [0.09, 2.52],
          [0.13, 2.63],
          [0.18, 2.68],
        ].map(([r, y]) => new T.Vector2(r, y)),
        48,
      ),
      x,
      0,
      0.09,
    );
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      add(
        bronze,
        new T.CylinderGeometry(0.012, 0.012, 2.2, 12),
        x + 0.09 * Math.cos(a),
        1.41,
        0.09 + 0.09 * Math.sin(a),
      );
    }
  }
  // The door hangs on its own hinge; light from the counter spills past it.
  const pivot = new T.Group(), kit = batch(3);
  pivot.position.set(-0.62, 0, 0.09);
  root.add(pivot);
  kit.box('walnut', 0.62, 0.42, 0, 1.22, 0.82, 0.06, 0.012);
  kit.box('walnut', 0.62, 2.3, 0, 1.22, 0.3, 0.06, 0.012);
  for (const x of [0.08, 1.16]) kit.box('walnut', x, 1.5, 0, 0.15, 1.36, 0.06, 0.012);
  kit.box('walnut', 0.62, 0.42, 0.035, 0.86, 0.5, 0.02, 0.008);
  kit.box('glass', 0.62, 1.48, 0, 0.96, 1.34, 0.01, 0);
  for (let i = 0; i < 5; i++) kit.rod('brass', 0.3 + i * 0.16, 1.48, 0.012, 0.01, 1.34);
  for (const s of [-1, 1]) kit.pipe('brass', [[1.13, 0.96, s * 0.04], [1.13, 0.97, s * 0.11], [1.13, 1.16, s * 0.11], [1.13, 1.17, s * 0.04]], 0.013, 12, 24);
  kit.box('brass', 0.62, 0.1, 0.036, 1.14, 0.16, 0.008, 0.002);
  pivot.add(kit.end());
  root.userData.leaf = pivot;
  const beyond = new T.Mesh(
    new T.PlaneGeometry(1.26, 2.46),
    new T.MeshBasicMaterial({
      map: canvasMap(128, 256, (c) => {
        const g = c.createRadialGradient(64, 110, 8, 64, 130, 150);
        g.addColorStop(0, '#f3b468');
        g.addColorStop(0.5, '#7a4722');
        g.addColorStop(1, '#170d08');
        c.fillStyle = g;
        c.fillRect(0, 0, 128, 256);
        c.fillStyle = '#1b100a';
        c.fillRect(0, 168, 128, 26);
        for (let i = 0; i < 4; i++) c.fillRect(22, 48 + i * 24, 84, 5);
      }),
    }),
  );
  beyond.position.set(0, 1.23, 0.016);
  beyond.layers.set(1);
  root.add(beyond);
  for (let i = 0; i < 4; i++)
    block(i % 2 ? bronze : iron, 0, 2.72 + i * 0.19, 0.05, 5.94 + i * 0.07, 0.18, 0.35 + i * 0.08);
  const sign = new T.Mesh(
    new T.PlaneGeometry(4.35, 0.54),
    new T.MeshBasicMaterial({
      map: canvasMap(1024, 128, (c) => {
        c.fillStyle = '#132523';
        c.fillRect(0, 0, 1024, 128);
        c.strokeStyle = '#bf8c5b';
        c.lineWidth = 5;
        c.strokeRect(6, 6, 1012, 116);
        c.textAlign = 'center';
        c.fillStyle = '#ffd5a2';
        c.font = 'bold 82px Georgia';
        c.fillText('HARBOR ARMS', 512, 92);
      }),
    }),
  );
  sign.position.set(0, 3.03, 0.4);
  root.add(sign);
  for (const [color, pieces] of parts) {
    const mesh = new T.Mesh(
      mergeGeometries(pieces),
      new T.MeshStandardMaterial({ color, roughness: 0.66, metalness: color === bronze ? 0.55 : 0.12 }),
    );
    if (color === 0x517075) {
      mesh.material.emissive.setHex(0x966637);
      mesh.material.emissiveIntensity = 0.58;
    }
    mesh.layers.set(1);
    root.add(mesh);
    for (const g of pieces) g.dispose();
  }
}
