import * as T from 'three';
import { canvasMap } from './world.js';

export function trees(scene, boxes, rand, maps) {
  const segments = [],
    sprays = [],
    shadows = [];
  const up = new T.Vector3(0, 1, 0),
    obj = new T.Object3D();
  function append(list) {
    obj.updateMatrix();
    list.push(obj.matrix.clone());
  }
  function branch(a, b, thickness) {
    const delta = b.clone().sub(a);
    obj.position.lerpVectors(a, b, 0.5);
    obj.scale.set(thickness, delta.length() * 1.08, thickness);
    obj.quaternion.setFromUnitVectors(up, delta.normalize());
    append(segments);
  }
  // A cutout twig with lance-shaped leaves, fine central veins and gaps.
  const leaves = canvasMap(512, 512, (c) => {
    c.translate(246, 492);
    c.strokeStyle = '#65472e';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -468);
    c.stroke();
    for (let j = 0; j < 11; j++)
      for (const side of [-1, 1]) {
        c.save();
        c.translate(0, -36 * j - rand() * 12);
        c.scale(side, 1);
        c.rotate(-0.37 - rand() * 0.63);
        const length = (232 - j * 10) * (0.7 + rand() * 0.3);
        c.lineWidth = 2;
        c.strokeStyle = '#594223';
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(length, 0);
        c.stroke();
        for (let i = 0; i < 7; i++) {
          c.save();
          c.translate((length * (i + 1)) / 7, 0);
          c.rotate((i % 2 ? 1 : -1) * (0.42 + rand() * 0.71));
          c.fillStyle = 'hsl(' + (72 + rand() * 49) + ',31%,' + (20 + rand() * 27) + '%)';
          c.beginPath();
          c.moveTo(0, 0);
          c.bezierCurveTo(15, -14, 32, -12, 61, 0);
          c.bezierCurveTo(31, 12, 17, 14, 0, 0);
          c.fill();
          c.strokeStyle = '#acaa6e95';
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(52, 0);
          c.stroke();
          c.restore();
        }
        c.restore();
      }
  });
  const shade = canvasMap(128, 128, (c) => {
    const gradient = c.createRadialGradient(64, 64, 0, 64, 64, 63);
    gradient.addColorStop(0, '#000f');
    gradient.addColorStop(0.36, '#0008');
    gradient.addColorStop(1, '#0000');
    c.fillStyle = gradient;
    c.fillRect(0, 0, 128, 128);
  });
  for (const s of [-1, 1])
    for (let j = -14; j <= 14; j++) {
      const z = j * 20 + 4,
        x = s * 13.3;
      const cross = Math.abs(z - Math.round(z / 120) * 120);
      if (
        cross < 14 ||
        (z < -18 && z > -101) ||
        (s === 1 && Math.abs(z - 60) < 12) ||
        (s === -1 && Math.abs(z - 88) < 11)
      )
        continue;
      boxes.push({ x0: x - 0.16, x1: x + 0.16, z0: z - 0.16, z1: z + 0.16, h: 4, prop: true });
      obj.position.set(x, 0.144, z);
      obj.scale.setScalar(4);
      obj.rotation.set(0, 0, 0);
      append(shadows);
      const root = new T.Vector3(x, 0.1, z),
        fork = root.clone().add(new T.Vector3(rand() * 0.4 - 0.2, 1.8 + rand(), rand() * 0.32));
      branch(root, fork, 0.184);
      const height = 2.4 + rand() * 2.4;
      for (let i = 0; i < 8; i++) {
        const a = i * 2.4 + rand() * 0.8,
          reach = (2.8 - i * 0.24) * (0.57 + rand() * 0.54);
        const end = fork
          .clone()
          .add(new T.Vector3(Math.cos(a) * reach, (0.19 + i * 0.113) * height, Math.sin(a) * reach));
        const elbow = fork.clone().lerp(end, 0.52);
        elbow.y -= 0.41;
        branch(fork, elbow, 0.087);
        branch(elbow, end, 0.054);
        for (let b = 0; b < 4; b++) {
          const tip = end.clone().add(new T.Vector3(rand() * 1.6 - 0.8, rand() * 1.55, rand() * 1.6 - 0.8));
          branch(end, tip, 0.022);
          for (let k = 0; k < 3; k++) {
            obj.position.lerpVectors(end, tip, 0.52 + k * 0.29);
            obj.rotation.set(rand() * 1.8 - 0.9, a + rand() * 3, rand() * 2.8 - 1.4);
            obj.scale.setScalar(1.04 + rand() * 0.97);
            append(sprays);
          }
        }
      }
    }
  function instances(geo, mat, list) {
    const mesh = new T.InstancedMesh(geo, mat, list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    scene.add(mesh);
    return mesh;
  }
  instances(new T.CylinderGeometry(0.56, 1, 1, 6), maps.finish(0x544338), segments);
  instances(
    new T.PlaneGeometry().rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }),
    shadows,
  ).layers.set(1);
  const material = new T.MeshStandardMaterial({
    map: leaves,
    alphaTest: 0.37,
    side: T.DoubleSide,
    roughness: 0.85,
  });
  const wind = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = wind;
    shader.vertexShader =
      'uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float phase=windTime*1.54+dot(instanceMatrix[3].xz,vec2(.6,1.18));
      transformed.x+=uv.y*uv.y*(.053*sin(phase)+.017*sin(phase*3.1));
    `,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      outgoingLight+=diffuseColor.rgb*reflectedLight.indirectDiffuse*.65;
      if(!gl_FrontFacing)outgoingLight+=.32*reflectedLight.directDiffuse*vec3(.87,1.,.55);
      #include <opaque_fragment>`,
    );
  };
  const twig = new T.PlaneGeometry(1, 1, 2, 3);
  const p = twig.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.22 * Math.abs(p.getX(i)) - 0.42 * p.getY(i) ** 2);
  twig.computeVertexNormals();
  instances(twig, material, sprays);
  const update = (t) => (wind.value = t);
  return Object.assign(update, { material, twig });
}
