import * as T from 'three';

// The garage door, shared by the city's bay and the one under the highway.
export function rollShutter(scene) {
  // Roll-up shutter. Slats above the header are wound away, so only the ones
  // still hanging are drawn.
  const slatShape = new T.Shape();
  slatShape.moveTo(-0.02, 0);
  slatShape.quadraticCurveTo(0.055, 0.045, 0.05, 0.1);
  slatShape.quadraticCurveTo(0.055, 0.155, -0.02, 0.196);
  slatShape.lineTo(-0.045, 0.196);
  slatShape.quadraticCurveTo(0.02, 0.1, -0.045, 0);
  const SLATS = 28,
    curtain = new T.InstancedMesh(
      new T.ExtrudeGeometry(slatShape, { depth: 18.7, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -9.35),
      new T.MeshStandardMaterial({ color: 0x737b85, roughness: 0.42, metalness: 0.72 }),
      SLATS,
    ),
    rail = new T.Mesh(new T.BoxGeometry(0.16, 0.15, 18.7), new T.MeshStandardMaterial({ color: 0x1d2126, roughness: 0.6, metalness: 0.5 })),
    lift = new T.Matrix4();
  curtain.frustumCulled = false;
  curtain.layers.set(1);
  rail.layers.set(1);
  scene.add(curtain, rail);
  const shutter = {
    open: 1,
    set(open) {
      shutter.open = open;
      const bottom = 0.15 + open * 5.5;
      curtain.count = 0;
      for (let i = 0; i < SLATS; i++) {
        const y = bottom + 0.14 + i * 0.196;
        if (y < 5.6) curtain.setMatrixAt(curtain.count++, lift.makeTranslation(19.35, y, -180));
      }
      curtain.visible = rail.visible = open < 1;
      curtain.instanceMatrix.needsUpdate = true;
      rail.position.set(19.35, bottom + 0.07, -180);
    },
  };
  shutter.set(1);
  return shutter;
}
