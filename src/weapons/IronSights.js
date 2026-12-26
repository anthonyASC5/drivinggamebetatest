import { canvasMap } from '../world.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rifle } from './AK47.js';
import { desertEagle } from './DesertEagle.js';

// Keep the sight line on the centre ray. Shorten the view model uniformly so
// a nearby wall can't come between the rear notch and the front post.
export function ironSights(scene) {
  const rig = new T.Group();
  scene.add(rig);
  rig.visible = false;
  rig.scale.setScalar(0.54);
  const models = [rifle(rig, true), desertEagle(rig)];
  // The flashlight is centimetres from the camera. Shade the gun separately
  // so its inverse-square falloff doesn't wash out the sight posts.
  const matcap = canvasMap(128, 128, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 128);
    ['#ebf2ff', '#8b99ab', '#b0bacc', '#828b9b', '#505766', '#b8a38d', '#494f5c'].forEach((v, k) =>
      grad.addColorStop(k / 6, v),
    );
    c.fillStyle = grad;
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#ffffff77';
    c.fillRect(10, 12, 9, 104);
    c.fillRect(100, 12, 13, 104);
  });
  const shaded = (color) => new T.MeshMatcapMaterial({ color, matcap });
  const glove = shaded(0x4d525b);
  models.forEach((model, i) => {
    model.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material.isMeshStandardMaterial) {
        const original = o.material;
        o.material = shaded(original.color.clone().multiplyScalar(i ? 1 : 1.95));
        original.dispose();
      }
      o.castShadow = false;
    });
    const grips = [];
    for (const side of [-1, 1]) {
      const x = side * (i ? 0.04 : 0.049),
        y = i ? -0.006 : side < 0 ? 0.045 : 0,
        z = i ? 0.023 : side < 0 ? -0.34 : 0.05;
      grips.push(
        new T.SphereGeometry(0.059, 18, 12).scale(0.77, 1.16, 1.4).translate(x, y, z),
        new T.CylinderGeometry(0.055, 0.091, 0.43, 14)
          .rotateX(-0.97)
          .rotateZ(side * 0.53)
          .translate(x * 2.27, y - 0.102, z + 0.18),
      );
      for (let n = 0; n < 4; n++)
        grips.push(
          new T.SphereGeometry(0.017, 10, 7)
            .scale(1, 1, 2)
            .translate(x * 0.84, y + 0.04 - 0.022 * n, z - 0.044),
        );
    }
    model.add(new T.Mesh(mergeGeometries(grips), glove));
    const details = [];
    if (!i) {
      details.push(
        new T.CylinderGeometry(0.033, 0.033, 0.29, 18).rotateX(Math.PI / 2).translate(0, 0.132, -0.102),
      );
      for (let k = 0; k < 4; k++)
        details.push(new T.TorusGeometry(0.033, 0.002, 6, 24).translate(0, 0.132, -0.01 - k * 0.038));
      details.push(new T.BoxGeometry(0.021, 0.018, 0.02).translate(0, 0.132, 0.044));
    } else {
      details.push(new T.BoxGeometry(0.022, 0.034, 0.025).rotateX(0.35).translate(0, 0.095, 0.061));
      for (let k = 0; k < 6; k++)
        details.push(
          new T.BoxGeometry(0.023, 0.002, 0.007).translate(0, 0.103 - k * 0.004, 0.073 - k * 0.0014),
        );
    }
    model.add(new T.Mesh(mergeGeometries(details), shaded(0x555c67)));
    model.traverse((o) => o.layers.set(1));
  });
  return {
    rig,
    pose(camera, pistol, kick, reload, blend) {
      rig.visible = true;
      rig.position.copy(camera.position);
      rig.quaternion.copy(camera.quaternion);
      const model = models[+pistol],
        lower = Math.sin((Math.PI * reload) / 1.7);
      models[0].visible = !pistol;
      models[1].visible = pistol;
      model.position.set(
        0.095 * lower,
        -(pistol ? 0.153 : 0.212) - 0.17 * lower - 0.22 * (1 - blend),
        -(pistol ? 0.38 : 0.41) + kick * 0.065,
      );
      model.rotation.set(kick * 0.68 - 0.29 * lower, 0, -lower * 0.64);
      return model;
    },
  };
}
