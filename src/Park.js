import * as T from 'three';
import { prop } from './systems/Props.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bark, herringbone, limestone, soil, tiled } from './Textures.js';
import { lightingFixtures } from './graphics.js';
import { loadModel } from './systems/Models.js';
import { canvasMap } from './world.js';

// Hollow Park fills one city block. Everything is generated from the seed
// below except the angel, which is sculpted by tools/sculpt.mjs.
export const park = { x: -60, z: 180, half: 46, gate: 5, basin: 6.5, water: 0.62, ground: 0.14 };
export const inPark = (x, z, pad = 0) => Math.max(Math.abs(x - park.x), Math.abs(z - park.z)) < park.half + pad;
const V = (x, y, z) => new T.Vector3(x, y, z);

// A tapering branch swept along a wandering path. Rings share vertices, so a
// limb reads as one continuous surface instead of stacked cylinders.
function tube(out, path, radii, sides, flare) {
  const start = out.p.length / 3,
    t = V(0, 0, 0),
    n = V(1, 0, 0),
    b = V(0, 0, 0);
  let along = 0;
  path.forEach((c, i) => {
    t.subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]).normalize();
    n.addScaledVector(t, -n.dot(t));
    if (n.lengthSq() < 0.01) n.set(0, 0, 1).addScaledVector(t, -t.z);
    n.normalize();
    b.crossVectors(t, n);
    if (i) along += c.distanceTo(path[i - 1]);
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2,
        lobes = flare ? 1 + flare * Math.exp(-along * 2.1) * (0.7 + 0.5 * Math.sin(a * 5 + 1) + 0.25 * Math.sin(a * 3)) + 0.07 * Math.sin(a * 4 + along * 1.3) : 1,
        r = radii[i] * lobes,
        x = Math.cos(a),
        y = Math.sin(a);
      out.p.push(c.x + (n.x * x + b.x * y) * r, c.y + (n.y * x + b.y * y) * r, c.z + (n.z * x + b.z * y) * r);
      out.uv.push((k / sides) * Math.max(1, Math.round(radii[0] * 5)), along * 0.45);
    }
  });
  const w = sides + 1;
  for (let i = 0; i < path.length - 1; i++)
    for (let k = 0; k < sides; k++) {
      const a = start + i * w + k;
      out.i.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
}
function oak(seed) {
  let n = seed * 7919 + 13;
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647,
    limbs = [],
    tips = [];
  (function grow(from, dir, length, radius, depth) {
    const steps = depth === 0 ? 9 : 6 - Math.min(2, depth - 1),
      path = [from.clone()],
      radii = [radius],
      end = depth > 3 ? 0.3 : 0.58;
    const d = dir.clone();
    for (let i = 1; i <= steps; i++) {
      // Old wood kinks sideways, then turns back towards the light.
      d.add(V(rnd() - 0.5, (rnd() - 0.42) * 0.7, rnd() - 0.5).multiplyScalar(depth ? 0.62 : 0.26)).add(V(0, depth > 1 ? 0.05 : 0.12, 0)).normalize();
      path.push(path[i - 1].clone().addScaledVector(d, length / steps));
      radii.push(T.MathUtils.lerp(radius, radius * end, i / steps));
    }
    limbs.push({ path, radii, depth });
    if (depth >= 5) return tips.push([path.at(-1), d.clone()]);
    const kids = depth === 0 ? 4 : depth < 3 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const at = depth === 0 ? steps - (k > 2 ? 2 : 0) : Math.max(2, steps - Math.floor(k * 1.6)),
        a = (k / kids) * Math.PI * 2 + rnd() * 1.6;
      const side = V(Math.cos(a), 0.25 + rnd() * 0.5, Math.sin(a)).normalize();
      grow(path[at], d.clone().lerp(side, depth ? 0.55 + rnd() * 0.2 : 0.72).normalize(), length * (depth ? 0.66 + rnd() * 0.16 : 0.72 + rnd() * 0.16), radii[at] * (0.6 + rnd() * 0.16), depth + 1);
    }
  })(V(0, -0.1, 0), V(rnd() * 0.24 - 0.12, 1, rnd() * 0.24 - 0.12).normalize(), 3.3 + rnd() * 0.8, 0.36 + rnd() * 0.12, 0);
  const build = (sides, most) => {
    const out = { p: [], uv: [], i: [] };
    for (const l of limbs) if (l.depth <= most) tube(out, l.path, l.radii, Math.max(3, sides - l.depth * 2), l.depth ? 0 : 0.85);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(out.p, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(out.uv, 2));
    g.setIndex(out.i);
    g.computeVertexNormals();
    return g;
  };
  return { near: build(18, 5), far: build(7, 4), tips };
}

export function buildPark(scene, boxes, lights, noise, foliage) {
  const root = new T.Group();
  root.name = 'Hollow Park';
  root.position.set(park.x, park.ground, park.z);
  scene.add(root);
  let seed = 90127;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mirror = { map: { value: null }, vp: { value: new T.Matrix4() }, strength: { value: 0 }, time: { value: 0 }, noise: { value: noise } };
  const stone = new T.MeshStandardMaterial({ ...tiled(limestone(), 0.4, 0.4), normalScale: new T.Vector2(0.8, 0.8) }),
    iron = new T.MeshStandardMaterial({ color: 0x15181a, metalness: 0.72, roughness: 0.52 }),
    earth = new T.MeshStandardMaterial(soil()),
    wood = new T.MeshStandardMaterial({ ...tiled(bark(), 0.6, 2), color: 0x9b8468 });
  const solid = (x, z, w, d, h, prop = true) => boxes.push({ x0: park.x + x - w / 2, x1: park.x + x + w / 2, z0: park.z + z - d / 2, z1: park.z + z + d / 2, h, prop });
  const merge = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
  function mesh(g, m, far = 0) {
    const o = new T.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    if (far) o.layers.set(1);
    root.add(o);
    return o;
  }
  // World-space UVs for lathe and box parts keep the stone at one scale.
  const metric = (g) => {
    const p = g.attributes.position, m = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const up = Math.abs(m.getY(i)) > 0.7, round = Math.atan2(p.getX(i), p.getZ(i)) * Math.hypot(p.getX(i), p.getZ(i));
      uv[i * 2] = up ? p.getX(i) : round;
      uv[i * 2 + 1] = up ? p.getZ(i) : p.getY(i);
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    return g;
  };

  // --- Brick floor with puddles that reflect the trees ---------------------
  const floor = new T.MeshStandardMaterial({ ...tiled(herringbone(), 30, 30), normalScale: new T.Vector2(1.1, 1.1) });
  const reflectHead = `varying vec3 parkAt;uniform sampler2D mirrorMap,pondNoise;uniform mat4 mirrorVP;uniform float mirrorOn,pondTime;\n`;
  const project = (m, body, normal = '') => {
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { mirrorMap: mirror.map, mirrorVP: mirror.vp, mirrorOn: mirror.strength, pondTime: mirror.time, pondNoise: mirror.noise });
      shader.vertexShader = 'varying vec3 parkAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nparkAt=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader = reflectHead + shader.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + normal).replace('#include <opaque_fragment>', body + '\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'park' + body.length + normal.length;
  };
  project(
    floor,
    `vec4 pc=mirrorVP*vec4(parkAt.x,${park.water + park.ground},parkAt.z,1.);
     vec2 at=pc.xy/pc.w*.5+.5+normal.xz*vec2(.01,.03);
     float edge=smoothstep(0.,.05,min(min(at.x,1.-at.x),min(at.y,1.-at.y)));
     float graze=.05+.95*pow(1.-max(normalize(cameraPosition-parkAt).y,0.),4.);
     outgoingLight=mix(outgoingLight,texture2D(mirrorMap,at).rgb,puddle*edge*graze*mirrorOn*.85);`,
    `float puddle=smoothstep(.54,.66,texture2D(pondNoise,parkAt.xz*.019).b+.16*texture2D(pondNoise,parkAt.xz*.083).b-.08);
     normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),puddle*.9));
     diffuseColor.rgb*=1.-.45*puddle;roughnessFactor=mix(roughnessFactor,.07,puddle);`,
  );
  const ground = new T.Mesh(new T.PlaneGeometry(97, 97).rotateX(-Math.PI / 2), floor);
  ground.receiveShadow = true;
  ground.layers.set(1);
  ground.position.y = 0.002;
  root.add(ground);

  // --- Fountain -------------------------------------------------------------
  const lathe = (points, seg = 128) => metric(new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), seg));
  const R = park.basin,
    level = park.water;
  const masonry = [
    lathe([[R + 1.1, 0], [R + 1.1, 0.13], [R + 1.02, 0.17], [R + 0.42, 0.18], [R + 0.4, 0.3], [R + 0.26, 0.36], [R + 0.24, 0.62], [R + 0.34, 0.68], [R + 0.44, 0.74], [R + 0.44, 0.84], [R + 0.36, 0.88], [R - 0.12, 0.88], [R - 0.2, 0.82], [R - 0.22, 0.1], [0, 0.08]]),
    lathe([[1.9, 0.08], [1.86, 0.5], [1.5, 0.62], [0.92, 0.72], [0.78, 0.92], [0.66, 1.3], [0.74, 1.62], [1.1, 1.86], [1.9, 2.02], [2.55, 2.2], [2.72, 2.34], [2.72, 2.42], [2.6, 2.45], [2.42, 2.36], [1.2, 2.26], [0.9, 2.3], [0.86, 2.52], [0, 2.56]], 96),
  ];
  // Fluted buttresses divide the outer wall into sixteen carved panels.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2,
      post = mergeGeometries([new T.BoxGeometry(0.42, 0.72, 0.36).translate(0, 0.42, 0), new T.CylinderGeometry(0.11, 0.11, 0.5, 12).translate(0, 0.45, 0.2), new T.SphereGeometry(0.2, 16, 10).translate(0, 1.0, -0.08)].map((g) => g.toNonIndexed()));
    masonry.push(metric(post.translate(0, 0, R + 0.32).rotateY(a)));
  }
  mesh(merge(masonry), stone);
  for (const [w, d] of [[R * 2 + 1.1, R * 0.95], [R * 0.95, R * 2 + 1.1], [R * 1.6, R * 1.6]]) solid(0, 0, w, d, 1.1);
  boxes.at(-1).h = boxes.at(-2).h = boxes.at(-3).h = 1.0;
  solid(0, 0, 1.7, 1.7, 5.2);
  const pond = new T.MeshStandardMaterial({ color: 0x0c0f0a, roughness: 0.06, metalness: 0.05 });
  project(
    pond,
    `vec4 pc=mirrorVP*vec4(parkAt,1.);
     vec2 at=pc.xy/pc.w*.5+.5+ripple*.035;
     float graze=.1+.9*pow(1.-max(normalize(cameraPosition-parkAt).y,0.),3.);
     outgoingLight=mix(outgoingLight+vec3(.012,.004,.002),texture2D(mirrorMap,clamp(at,.002,.998)).rgb*vec3(.86,.93,.84),graze*mirrorOn*.92);`,
    `vec2 fromCore=parkAt.xz-vec2(${park.x.toFixed(1)},${park.z.toFixed(1)});float away=length(fromCore);
     vec2 ripple=(fromCore/max(away,.01))*(.5*sin(away*13.-pondTime*7.)*exp(-abs(away-2.6)*.9)+.12*sin(away*31.-pondTime*11.)*exp(-abs(away-2.7)*1.6));
     ripple+=(texture2D(pondNoise,parkAt.xz*.05+pondTime*.011).rg+texture2D(pondNoise,parkAt.zx*.031-pondTime*.013).rg-1.)*.35;
     normal=normalize(mat3(viewMatrix)*vec3(-ripple.x*.32,1.,-ripple.y*.32));`,
  );
  const water = new T.Mesh(new T.RingGeometry(0.9, R - 0.18, 96, 1).rotateX(-Math.PI / 2), pond);
  water.position.y = level;
  water.layers.set(1);
  const cup = new T.Mesh(new T.RingGeometry(0.8, 2.5, 64, 1).rotateX(-Math.PI / 2), pond);
  cup.position.y = 2.41;
  cup.layers.set(1);
  root.add(water, cup);
  // Water sheets over the bowl's lip and arcs in from the rim.
  const falls = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { time: mirror.time },
    vertexShader: 'varying vec2 v;varying float dist;void main(){v=uv;vec4 q=modelViewMatrix*vec4(position,1.);dist=-q.z;gl_Position=projectionMatrix*q;}',
    fragmentShader: `varying vec2 v;varying float dist;uniform float time;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){float s=n(vec2(v.x*90.,v.y*2.4+time*2.6))*.65+n(vec2(v.x*210.,v.y*5.+time*4.1))*.35;
      float a=smoothstep(.46,.86,s+(1.-v.y)*.12)*(.34+.3*(1.-v.y));gl_FragColor=vec4(vec3(.21,.25,.25)*(.35+s),a*smoothstep(46.,20.,dist));}`,
  });
  const curtain = [];
  for (const [r0, r1, y0, y1] of [[2.72, 2.98, 2.36, level]]) {
    const g = new T.CylinderGeometry(r0, r1, y0 - y1, 96, 8, true).translate(0, (y0 + y1) / 2, 0);
    curtain.push(g.toNonIndexed());
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2, pts = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12, r = R - 0.35 - t * 2.6;
      pts.push(V(Math.sin(a) * r, 0.95 + 2.5 * t - 3 * t * t + (level - 0.45) * t * 0.9, Math.cos(a) * r));
    }
    const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts.reverse()), 18, 0.035, 6), uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getY(k) * 0.12 + i * 0.3, uv.getX(k));
    curtain.push(g.toNonIndexed());
  }
  const sheets = new T.Mesh(mergeGeometries(curtain), falls);
  sheets.layers.set(1);
  root.add(sheets);
  loadModel('assets/environments/statue.glb').then((model) => {
    if (!model) return;
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, normalMap: null });
      o.castShadow = true;
    });
    model.scale.setScalar(1.3);
    model.position.y = 2.5;
    root.add(model);
  });

  // --- Trees ----------------------------------------------------------------
  const barkSkin = new T.MeshStandardMaterial({ ...bark(), normalScale: new T.Vector2(1.5, 1.5), color: 0xb9aca0 }),
    species = [1, 2, 3, 5].map(oak),
    leaves = [],
    kerbs = [],
    beds = [],
    spots = [],
    m = new T.Object3D();
  for (let gx = -4; gx <= 4; gx++)
    for (let gz = -4; gz <= 4; gz++) {
      const x = gx * 9.6 + (rnd() - 0.5) * 3.4, z = gz * 9.6 + (rnd() - 0.5) * 3.4, r = Math.hypot(x, z);
      if (Math.min(Math.abs(x), Math.abs(z)) < 7.4 || r < 19 || Math.max(Math.abs(x), Math.abs(z)) > 42 || rnd() < 0.2) continue;
      spots.push([x, z]);
    }
  for (const [i, [x, z]] of spots.entries()) {
    const kind = species[i % species.length], size = 0.92 + rnd() * 0.5, turn = rnd() * 6.28;
    const lod = new T.LOD();
    for (const [g, d] of [[kind.near, 0], [kind.far, 34]]) {
      const o = new T.Mesh(g, barkSkin);
      o.castShadow = true;
      lod.addLevel(o, d);
    }
    lod.position.set(x, 0.12, z);
    lod.rotation.y = turn;
    lod.scale.setScalar(size);
    root.add(lod);
    kerbs.push(metric(new T.TorusGeometry(1.5, 0.13, 8, 40).rotateX(Math.PI / 2).scale(1, 1.5, 1)).translate(x, 0.07, z));
    beds.push(new T.CircleGeometry(1.5, 28).rotateX(-Math.PI / 2).translate(x, 0.13, z));
    solid(x, z, 0.95 * size, 0.95 * size, 4);
    if (i % 5 > 2) continue;
    // A few clinging sprays, never a full canopy.
    lod.updateMatrixWorld(true);
    kind.tips.forEach(([p, d], k) => {
      if ((k + i) % 3) return;
      m.position.copy(p).applyMatrix4(lod.matrixWorld);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), d);
      m.rotateY(k * 2.1);
      m.scale.setScalar(0.7 + ((k * 37) % 11) / 16);
      m.updateMatrix();
      leaves.push(m.matrix.clone());
    });
  }
  mesh(merge(kerbs), stone, 1);
  // Boulders shouldered up through the paving, well clear of the avenues.
  const rocks = [];
  const lie = (() => { let k = 5113; return () => (k = (k * 16807) % 2147483647) / 2147483647; })();
  for (let tries = 0; tries < 900 && rocks.length < 22; tries++) {
    const x = (lie() - 0.5) * 82, z = (lie() - 0.5) * 82, big = rocks.length < 5, size = big ? 0.7 + lie() * 0.3 : 0.28 + lie() * 0.3, reach = size * 1.25;
    if (Math.min(Math.abs(x), Math.abs(z)) < 8.6 + reach || Math.hypot(x, z) < 15) continue;
    if (spots.some(([a, b]) => Math.hypot(a - x, b - z) < 2.5 + reach) || rocks.some(([a, b, r]) => Math.hypot(a - x, b - z) < 5 + r)) continue;
    rocks.push([x, z, reach, size]);
  }
  mesh(merge(beds), earth, 1);
  const canopy = new T.InstancedMesh(foliage.twig, foliage.material, leaves.length);
  leaves.forEach((q, i) => canopy.setMatrixAt(i, q));
  canopy.layers.set(1);
  scene.add(canopy);

  // --- Fence, gates, lamps, benches and graves --------------------------------
  const H = park.half, G = park.gate, pickets = [], ironwork = [], pillars = [];
  function pillar(x, z, tall) {
    const h = tall ? 3.3 : 2.5, w = tall ? 0.95 : 0.7;
    for (const [y, hh, ww] of [[0.22, 0.44, w + 0.18], [h / 2, h, w], [h - 0.05, 0.16, w + 0.26], [h + 0.12, 0.2, w + 0.12]]) pillars.push(metric(new T.BoxGeometry(ww, hh, ww).translate(0, y, 0)).translate(x, 0, z));
    pillars.push(metric(new T.SphereGeometry(w * 0.36, 20, 14).translate(0, h + 0.48, 0)).translate(x, 0, z));
    solid(x, z, w, w, h);
  }
  for (const side of [0, 1, 2, 3]) {
    const q = new T.Matrix4().makeRotationY((side * Math.PI) / 2), p = V(0, 0, 0);
    const put = (x, z) => p.set(x, 0, z).applyMatrix4(q);
    for (const s of [-1, 1]) {
      const from = G + 0.5, to = H, length = to - from;
      for (let u = from + 0.25; u < to - 0.2; u += 0.21) { put(s * u, -H); pickets.push([p.x, p.z, 0.94 + ((Math.sin(u * 57) + 1) % 0.09), side]); }
      const rail = (y) => { const g = new T.BoxGeometry(length, 0.055, 0.06).translate(s * (from + length / 2), y, -H); ironwork.push(g.applyMatrix4(q)); };
      rail(0.32); rail(1.72); rail(1.94);
      for (const u of [G + 0.5, G + 0.5 + length / 3, G + 0.5 + (length * 2) / 3]) { put(s * u, -H); pillar(p.x, p.z, u === G + 0.5); }
      put(s * (from + length / 2), -H);
      solid(p.x, p.z, side % 2 ? 0.3 : length, side % 2 ? length : 0.3, 2.3);
      // Gate leaves stand open, one of them off its hinge.
      const leaf = [];
      for (let k = 0; k <= 14; k++) { const u = 0.12 + k * 0.29, h = 2.1 + 0.75 * Math.sin((k / 14) * Math.PI * 0.5); leaf.push(new T.CylinderGeometry(0.017, 0.017, h, 6).translate(u, h / 2 + 0.12, 0), new T.ConeGeometry(0.035, 0.16, 6).translate(u, h + 0.2, 0)); }
      for (const y of [0.3, 1.2, 2.05]) leaf.push(new T.BoxGeometry(4.2, 0.05, 0.05).translate(2.18, y, 0));
      for (let k = 0; k < 6; k++) leaf.push(new T.TorusGeometry(0.17, 0.014, 6, 24).translate(0.55 + k * 0.65, 1.62, 0));
      // The swung leaves are iron too: a run of small blocks follows each one.
      for (let k = 0; k < 9; k++) {
        const u = 0.3 + k * 0.48, a = s > 0 ? -1.95 : -1.2;
        put(s * (G + 0.05) + u * Math.cos(a), -H - u * Math.sin(a));
        solid(p.x, p.z, 0.42, 0.42, 2.6);
      }
      const g = merge(leaf).rotateZ(side === 1 && s > 0 ? -0.09 : 0).rotateY(s > 0 ? -1.95 : -1.2).translate(s * (G + 0.05), 0, -H);
      ironwork.push(g.applyMatrix4(q));
    }
    pillar(...put(-H, -H).toArray().filter((_, i) => i !== 1), true);
    // Arched overthrow with the park's name.
    const arch = [];
    for (const [r, t] of [[5.35, 0.05], [4.9, 0.04]]) arch.push(new T.TorusGeometry(r, t, 8, 48, Math.PI).scale(1, 0.34, 1).translate(0, 3.5, -H));
    for (let k = 1; k < 24; k++) { const a = (k / 24) * Math.PI; arch.push(new T.TorusGeometry(0.1, 0.012, 5, 14).translate(Math.cos(a) * 5.12, 3.5 + Math.sin(a) * 5.12 * 0.34, -H)); }
    ironwork.push(merge(arch).applyMatrix4(q));
    const name = new T.Mesh(new T.PlaneGeometry(6.4, 0.8), nameplate());
    name.position.copy(put(0, -H)).setY(4.35);
    name.rotation.y = (side * Math.PI) / 2 + Math.PI;
    root.add(name);
  }
  const picket = merge([new T.CylinderGeometry(0.016, 0.016, 2.05, 5, 1, true).translate(0, 1.02, 0), new T.ConeGeometry(0.036, 0.2, 5).translate(0, 2.14, 0), new T.SphereGeometry(0.03, 6, 4).translate(0, 2.02, 0)]);
  const railing = new T.InstancedMesh(picket, iron, pickets.length);
  pickets.forEach(([x, z, s], i) => {
    m.position.set(x, 0, z);
    m.rotation.set((Math.sin(i * 12.9) ** 9) * 0.12, 0, (Math.sin(i * 7.7) ** 9) * 0.14);
    m.scale.set(1, s, 1);
    m.updateMatrix();
    railing.setMatrixAt(i, m.matrix);
  });
  root.add(railing);

  // Lamp glass uses an emissive map: bright mantle, sooty edges, dead flies.
  const glass = canvasMap(128, 128, (c) => {
    const g = c.createRadialGradient(64, 74, 4, 64, 70, 66);
    [['#fffbe6', 0], ['#ffd58a', 0.22], ['#a8692a', 0.6], ['#2a1607', 1]].forEach(([v, k]) => g.addColorStop(k, v));
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#1a0f06c0';
    for (let i = 0; i < 40; i++) c.fillRect((i * 53) % 128, 100 + ((i * 29) % 28), 2 + (i % 3), 2);
  });
  const lampGlass = new T.MeshStandardMaterial({ color: 0x2b2118, roughness: 0.25, emissive: 0xffffff, emissiveMap: glass, emissiveIntensity: 3.2 }),
    lampDead = new T.MeshStandardMaterial({ color: 0x1c2023, roughness: 0.2, metalness: 0.2 });
  const lit = [], dark = [];
  for (const [i, [x, z]] of [[-6, -14], [6, 14], [14, -6], [-14, 6], [-6, -31], [6, 31], [31, -6], [-31, 6], [6, -23], [-6, 23], [23, 6], [-23, -6]].entries()) {
    const post = [
      new T.CylinderGeometry(0.17, 0.24, 0.3, 12).translate(0, 0.15, 0), new T.CylinderGeometry(0.11, 0.16, 0.5, 12).translate(0, 0.5, 0), new T.CylinderGeometry(0.045, 0.07, 2.7, 10).translate(0, 2, 0),
      new T.TorusGeometry(0.075, 0.022, 6, 16).rotateX(Math.PI / 2).translate(0, 1.2, 0), new T.TorusGeometry(0.07, 0.02, 6, 16).rotateX(Math.PI / 2).translate(0, 3.2, 0), new T.BoxGeometry(0.62, 0.035, 0.035).translate(0, 3.05, 0),
      new T.CylinderGeometry(0.2, 0.13, 0.05, 6).translate(0, 3.38, 0), new T.ConeGeometry(0.3, 0.26, 6).translate(0, 4.02, 0), new T.SphereGeometry(0.05, 8, 6).translate(0, 4.18, 0),
    ];
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; post.push(new T.CylinderGeometry(0.011, 0.011, 0.52, 4).rotateZ(-0.13).translate(0.205, 3.65, 0).rotateY(a)); }
    const lean = i % 4 === 3 ? 0.07 : 0;
    ironwork.push(merge(post).rotateZ(lean).translate(x, 0, z));
    (i < 8 ? lit : dark).push(new T.CylinderGeometry(0.21, 0.145, 0.48, 6, 1, true).toNonIndexed().translate(0, 3.65, 0).rotateZ(lean).translate(x, 0, z));
    solid(x, z, 0.36, 0.36, 4);
    if (i < 8) {
      const light = lightingFixtures.parkLamp();
      light.position.set(park.x + x, park.ground + 3.5, park.z + z);
      lights.fixture(light);
    }
  }
  mesh(merge(lit), lampGlass);
  mesh(merge(dark), lampDead, 1);
  const slats = [];
  for (const [x, z, a] of [[-7, -18.5, Math.PI / 2], [7, -27, -Math.PI / 2], [7, 18.5, -Math.PI / 2], [-7, 28, Math.PI / 2], [18.5, -7, 0], [-19, 7, Math.PI], [28, 7, Math.PI], [-28, -7, 0]]) {
    const place = (g) => g.rotateY(a).translate(x, 0, z);
    for (let k = 0; k < 5; k++) slats.push(place(new T.BoxGeometry(1.9, 0.035, 0.085).translate(0, 0.46, -0.2 + k * 0.105)));
    for (let k = 0; k < 4; k++) if (x !== 7 || k !== 2) slats.push(place(new T.BoxGeometry(1.9, 0.09, 0.03).rotateX(0.16).translate(0, 0.62 + k * 0.125, -0.28 - k * 0.02)));
    for (const s of [-0.82, 0.82]) for (const [y, h, d, w] of [[0.23, 0.46, 0.18, 0.05], [0.44, 0.04, 0, 0.5], [0.72, 0.6, -0.3, 0.05]]) ironwork.push(place(new T.BoxGeometry(0.05, h, w).translate(s, y, d)));
    solid(x, z, a % Math.PI ? 0.6 : 1.9, a % Math.PI ? 1.9 : 0.6, 0.8);
  }
  mesh(merge(slats), wood);
  const graves = [];
  for (let i = 0; i < 190 && graves.length < 46; i++) {
    const x = (rnd() - 0.5) * 80, z = (rnd() - 0.5) * 80;
    if (Math.min(Math.abs(x), Math.abs(z)) < 9 || Math.hypot(x, z) < 17 || spots.some(([a, b]) => Math.hypot(a - x, b - z) < 2.3)) continue;
    const w = 0.55 + rnd() * 0.3, h = 0.7 + rnd() * 0.65, s = new T.Shape(), style = i % 3;
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h);
    if (style === 0) s.absarc(0, h, w / 2, 0, Math.PI, false);
    else if (style === 1) { s.lineTo(0, h + w * 0.55); s.lineTo(-w / 2, h); }
    else { s.lineTo(w * 0.36, h + 0.12); s.quadraticCurveTo(0, h + 0.3, -w * 0.36, h + 0.12); s.lineTo(-w / 2, h); }
    const slab = new T.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 12 }).translate(0, 0.08, -0.07);
    const plinth = new T.BoxGeometry(w + 0.24, 0.16, 0.42).toNonIndexed().translate(0, 0.08, 0);
    graves.push(metric(mergeGeometries([slab, plinth])).rotateX((rnd() - 0.5) * 0.34).rotateZ((rnd() - 0.5) * 0.26).rotateY(rnd() * 0.8 + (i % 2) * Math.PI).translate(x, -0.03, z));
    solid(x, z, w, 0.4, 1);
  }
  mesh(merge(graves), stone, 1);
  mesh(merge(pillars), stone);
  mesh(merge(ironwork), iron);

  // --- Fallen leaves and ground mist -------------------------------------------
  const litter = new T.InstancedMesh(new T.PlaneGeometry(0.15, 0.1).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ roughness: 0.95, side: T.DoubleSide }), 2600);
  const tint = new T.Color();
  for (let i = 0; i < 2600; i++) {
    const [tx, tz] = spots[i % spots.length], a = rnd() * 6.28, r = 0.4 + rnd() ** 0.7 * 9;
    m.position.set(T.MathUtils.clamp(tx + Math.cos(a) * r, -45, 45), 0.02 + rnd() * 0.02, T.MathUtils.clamp(tz + Math.sin(a) * r, -45, 45));
    if (Math.hypot(m.position.x, m.position.z) < R + 1.1) m.position.y = level + 0.012;
    m.rotation.set((rnd() - 0.5) * 0.7, rnd() * 6.28, (rnd() - 0.5) * 0.7);
    m.scale.setScalar(0.6 + rnd() * 0.9);
    m.updateMatrix();
    litter.setMatrixAt(i, m.matrix);
    litter.setColorAt(i, tint.setHSL(0.04 + rnd() * 0.06, 0.45, 0.1 + rnd() * 0.14));
  }
  litter.layers.set(1);
  root.add(litter);
  const haze = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { time: mirror.time, noiseMap: { value: noise }, glow: { value: 0 } },
    vertexShader: 'varying vec3 w;varying float d;void main(){w=(modelMatrix*vec4(position,1.)).xyz;vec4 q=viewMatrix*vec4(w,1.);d=-q.z;gl_Position=projectionMatrix*q;}',
    fragmentShader: `varying vec3 w;varying float d;uniform float time,glow;uniform sampler2D noiseMap;
      void main(){vec2 p=w.xz;float n=texture2D(noiseMap,p*.006+time*vec2(.0017,.0009)+w.y*.11).b*.6+texture2D(noiseMap,p*.017-time*vec2(.0013,.0021)).b*.4;
      vec2 e=abs(p-vec2(${park.x.toFixed(1)},${park.z.toFixed(1)}));float rim=1.-smoothstep(36.,47.,max(e.x,e.y));
      float a=smoothstep(.42,.74,n)*rim*smoothstep(1.2,7.,d)*.24;
      gl_FragColor=vec4(mix(vec3(.03,.036,.036),vec3(.03,.075,.02),glow),a);}`,
  });
  for (const y of [0.32, 0.68, 1.12]) {
    const o = new T.Mesh(new T.PlaneGeometry(94, 94).rotateX(-Math.PI / 2), haze);
    o.position.y = y;
    o.layers.set(1);
    o.renderOrder = 3 + y;
    root.add(o);
  }
  // Whatever the benches and graves left room for.
  const crowded = (x, z, r) => boxes.some((b) => !b.curb && park.x + x > b.x0 - r && park.x + x < b.x1 + r && park.z + z > b.z0 - r && park.z + z < b.z1 + r);
  let n = 0;
  for (const [x, z, reach, size] of rocks) {
    if (crowded(x, z, reach + 0.9)) continue;
    const kind = n++ % 7, o = prop(kind ? 'rock' + kind : 'boulder', { shadow: true });
    o.position.set(x, -0.12 * size, z);
    o.rotation.y = x * 7 + z;
    o.scale.setScalar(size);
    root.add(o);
    solid(x, z, reach * 1.5, reach * 1.5, (kind ? 1.25 : 1.85) * size);
  }
  return {
    ...park,
    root,
    mirror,
    haze,
    trees: spots.map(([x, z]) => [park.x + x, park.z + z]),
    lair: V(park.x, park.ground, park.z - 13),
    update(t, camera) {
      mirror.time.value = t;
      root.visible = canopy.visible = Math.max(Math.abs(camera.position.x - park.x), Math.abs(camera.position.z - park.z)) < 175;
    },
  };
}
let plate;
function nameplate() {
  return (plate ??= new T.MeshStandardMaterial({
    metalness: 0.7, roughness: 0.5, color: 0x9a8c6c, side: T.DoubleSide, alphaTest: 0.4,
    map: canvasMap(1024, 128, (c) => {
      c.fillStyle = '#fff';
      c.font = '600 84px Georgia, serif';
      c.textAlign = 'center';
      c.letterSpacing = '18px';
      c.fillText('HOLLOW PARK', 512, 92);
    }),
  }));
}
