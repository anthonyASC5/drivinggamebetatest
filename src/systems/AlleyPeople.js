import * as T from 'three';

// Costumes are built in metres around the same scale as the street actors and
// hang from a small joint chain: hips, chest and head. Returns its animator.
export function alleyPerson(root, monk) {
  const joints = {};
  for (const [name, parent, y] of [['hips', null, 0.88], ['chest', 'hips', 1.08], ['head', 'chest', 1.45]]) {
    const joint = (joints[name] = new T.Group());
    joint.userData.y = y;
    joint.position.y = y - (joints[parent]?.userData.y ?? 0);
    (joints[parent] ?? root).add(joint);
  }
  let bone = null;
  const cloth = monk ? 0xa45527 : 0xe25397;
  function part(g, color, x, y, z) {
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ color, roughness: 0.8 }));
    m.position.set(x, y - (bone?.userData.y ?? 0), z);
    m.layers.set(1);
    (bone ?? root).add(m);
    return m;
  }
  function ball(color, x, y, z, w, h, d) {
    const m = part(new T.SphereGeometry(1, 24, 16), color, x, y, z);
    m.scale.set(w, h, d);
    return m;
  }
  function sleeve(color, a, b, r) {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b),
      dir = to.clone().sub(from);
    const m = part(
      new T.CapsuleGeometry(r, Math.max(0, dir.length() - r), 6, 16),
      color,
      ...from.lerp(to, 0.5).toArray(),
    );
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
  }
  const skin = monk ? 0xb48b69 : 0xa46952;
  for (const s of [-1, 1]) {
    sleeve(0x35343c, [s * 0.12, 0.14, 0], [s * 0.115, 0.87, 0], 0.095);
    ball(0x272529, s * 0.12, 0.09, 0.04, 0.105, 0.083, 0.17);
  }
  const shape = monk
    ? [
        [0.31, 0.29],
        [0.33, 0.41],
        [0.19, 1.04],
        [0.25, 1.34],
        [0.14, 1.47],
      ]
    : [
        [0.22, 0.79],
        [0.26, 0.86],
        [0.235, 1.1],
        [0.27, 1.35],
        [0.14, 1.45],
      ];
  bone = joints.chest;
  const torso = part(
    new T.LatheGeometry(
      shape.map(([r, y]) => new T.Vector2(r, y)),
      40,
    ),
    cloth,
    0,
    0,
    0,
  );
  torso.scale.z = 0.75;
  bone = joints.head;
  if (!monk) ball(cloth, 0, 1.55, -0.042, 0.192, 0.21, 0.15);
  ball(skin, 0, 1.567, 0.028, 0.144, 0.194, 0.14);
  for (const s of [-1, 1]) {
    bone = joints.head;
    ball(0x37302c, s * 0.059, 1.593, 0.153, 0.018, 0.009, 0.009);
    bone = joints.chest;
    sleeve(cloth, [s * 0.215, 1.34, 0], [s * 0.276, 1.03, 0.09], 0.084);
    sleeve(cloth, [s * 0.276, 1.03, 0.09], [s * 0.12, 1.095, 0.28], 0.073);
    ball(skin, s * 0.118, 1.095, 0.278, 0.057, 0.062, 0.063);
  }
  if (monk) {
    bone = joints.head;
    ball(0xbcb9a9, 0, 1.45, 0.118, 0.107, 0.12, 0.058);
    bone = joints.chest;
    sleeve(0x6a301d, [-0.18, 1.41, 0.08], [0.16, 0.95, 0.13], 0.055);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 11;
      ball(0x563322, 0.127 * Math.cos(a), 1.42 - 0.16 * Math.sin(a), 0.17, 0.022, 0.022, 0.022);
    }
  } else {
    for (const [x, y, z, w, h, d] of [
      [0, 1.17, 0.3, 0.075, 0.102, 0.31],
      [0, 1.07, 0.28, 0.059, 0.16, 0.065],
      [0, 1.17, 0.5, 0.042, 0.043, 0.14],
      [-0.02, 1.17, 0.105, 0.06, 0.055, 0.12],
    ])
      part(new T.BoxGeometry(w, h, d), 0x282b2b, x, y, z);
  }
  const local = new T.Vector3();
  let yaw = 0,
    nod = 0;
  return (dt, t, eye) => {
    // Shift weight, breathe, and keep an eye on whoever comes close.
    joints.hips.rotation.set(0, 0.03 * Math.sin(t * 0.43), 0.018 * Math.sin(t * 0.61));
    joints.hips.position.x = 0.014 * Math.sin(t * 0.61);
    joints.chest.rotation.set(0.015 * Math.sin(t * 1.5), 0.05 * Math.sin(t * 0.37), -0.012 * Math.sin(t * 0.61));
    joints.chest.scale.setScalar(1 + 0.008 * Math.sin(t * 1.5));
    root.worldToLocal(local.copy(eye));
    const near = local.length() < 9,
      goal = near ? T.MathUtils.clamp(Math.atan2(local.x, local.z), -1.1, 1.1) : 0.5 * Math.sin(t * 0.31),
      k = 1 - Math.exp(-4 * dt);
    yaw += (goal - yaw) * k;
    nod += ((near ? T.MathUtils.clamp((1.55 - local.y) / Math.max(1, local.length()), -0.4, 0.4) : 0.08) - nod) * k;
    joints.head.rotation.set(nod, yaw * 0.72, 0);
    joints.chest.rotation.y += yaw * 0.24;
  };
}
