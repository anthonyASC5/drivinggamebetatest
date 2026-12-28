import * as T from 'three';
import { crate, ground, shelf, sign, tube } from './Kit.js';
import { starSpawn } from '../zombies/Vessk.js';
import { worldGun } from '../weapons/Arsenal.js';
import { blank } from '../weapons/Catalog.js';

// Under the manhole: a brick sewer, the cistern a meteor fell into, and past
// it a subway station that closed before anybody remembers.
const PI = Math.PI;
// Turn a surface to face inwards.
const inner = (geometry) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  for (const a of Object.values(g.attributes)) {
    const n = a.itemSize, d = a.array;
    for (let i = 0; i < d.length; i += n * 3) for (let k = 0; k < n; k++) [d[i + n + k], d[i + 2 * n + k]] = [d[i + 2 * n + k], d[i + n + k]];
  }
  const { normal } = g.attributes;
  for (let i = 0; i < normal.array.length; i++) normal.array[i] *= -1;
  return g;
};
export function depths(w) {
  const o = ground(w, 1060, 0, 4.2), g = w.g, R = 12, C = -12;
  const wet = new T.MeshStandardMaterial({ color: 0x0b0f0c, roughness: 0.05 });
  wet.userData.surface = null;
  const flow = { t: { value: 0 } };
  wet.onBeforeCompile = (shader) => {
    shader.uniforms.flow = flow.t;
    shader.vertexShader = 'varying vec3 at_;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nat_=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader = 'varying vec3 at_;uniform float flow;\n' + shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {vec2 q=at_.xz;vec2 r=vec2(sin(q.x*5.3+flow*1.1+sin(q.y*3.1))+sin(q.y*7.7-flow*1.9+q.x*2.),cos(q.y*4.7-flow*1.6+sin(q.x*2.7))+cos(q.x*8.9+flow*1.3));
      normal=normalize(mat3(viewMatrix)*vec3(r.x*.045,1.,r.y*.045));}`);
  };
  wet.customProgramCacheKey = () => 'sewer-water';
  // --- Tunnel, 26 metres north to the cistern --------------------------------------------
  const Z0 = 30, Z1 = -0.6;
  for (const s of [-1, 1]) {
    o.floor('slab', s > 0 ? 0.85 : -2.6, Z1, s > 0 ? 2.6 : -0.85, Z0);
    o.box('mossy', s * 0.88, -0.24, (Z0 + Z1) / 2, 0.1, 0.5, Z0 - Z1, 0.01);
    o.box('mossy', s * 2.65, 0.6, (Z0 + Z1) / 2, 0.1, 1.2, Z0 - Z1, 0);
    o.solid(s * 2.55, Z1, s * 3, Z0);
    for (const [y, r] of [[1.55, 0.09], [1.85, 0.05]]) o.rod('rust', s * 2.42, y, (Z0 + Z1) / 2, r, Z0 - Z1, 'z', 28);
    for (let i = 0; i < 10; i++) o.box('dark', s * 2.5, 1.66, Z1 + 2 + i * 3, 0.24, 0.6, 0.08, 0.01);
  }
  o.box('mossy', 0, -0.52, (Z0 + Z1) / 2, 1.8, 0.1, Z0 - Z1, 0);
  o.add(wet, new T.PlaneGeometry(1.7, Z0 - Z1).rotateX(-PI / 2), 0, -0.12, (Z0 + Z1) / 2);
  o.add('mossy', inner(new T.CylinderGeometry(2.62, 2.62, Z0 - Z1, 56, 12, true, -PI / 2, PI).rotateX(-PI / 2)), 0, 1.2, (Z0 + Z1) / 2);
  for (let i = 0; i < 8; i++) o.add('slab', new T.TorusGeometry(2.6, 0.14, 10, 48, PI), 0, 1.2, Z0 - 2 - i * 3.9);
  o.wall('mossy', -2.7, Z0, 2.7, Z0);
  for (let i = 0; i < 13; i++) {
    o.rod('rust', 2.3, 0.35 + i * 0.32, Z0 - 0.28, 0.016, 0.44, 'x', 14);
    if (!i) for (const x of [2.06, 2.54]) o.rod('rust', x, 2.2, Z0 - 0.28, 0.022, 4.4);
  }
  // Grates over the channel, side pipes, and what has been washed down.
  for (const z of [25, 14, 4]) for (let i = 0; i < 12; i++) o.box('rust', -0.83 + i * 0.15, 0.0, z, 0.03, 0.05, 1.8, 0.006);
  for (const [z, s] of [[21, -1], [11, 1], [6, -1]]) {
    o.add('rust', new T.TorusGeometry(0.42, 0.07, 14, 48).rotateY(PI / 2), s * 2.58, 0.75, z);
    o.add('screen', new T.CircleGeometry(0.4, 40).rotateY((-s * PI) / 2), s * 2.585, 0.75, z);
    o.add(wet, new T.CylinderGeometry(0.12, 0.2, 0.75, 24, 1, true), s * 2.5, 0.37, z);
  }
  for (let i = 0; i < 40; i++) o.box(['paper', 'rot', 'dark', 'hide'][i % 4], (Math.sin(i * 7.3) > 0 ? 1 : -1) * (1.2 + Math.abs(Math.sin(i * 3.3)) * 1.1), 0.02, 1 + ((i * 7.7) % 27), 0.1 + 0.16 * Math.abs(Math.sin(i * 1.7)), 0.03, 0.08 + 0.12 * Math.abs(Math.cos(i)), 0.008, i);
  o.place(sign('TURN BACK', { w: 1.9, h: 0.5, ink: '#7d1410', font: '700 110px Helvetica,Arial' }), -2.58, 1.02, 16, PI / 2);
  // --- Cistern ---------------------------------------------------------------------------
  o.add('slab', new T.CircleGeometry(R + 0.2, 96).rotateX(-PI / 2), 0, 0, C);
  o.add(wet, new T.RingGeometry(3.2, R, 96, 1).rotateX(-PI / 2), 0, 0.035, C);
  const gap = 0.215;
  for (const [from, to] of [[gap, PI - 0.115], [PI + 0.115, 2 * PI - gap]]) o.add('mossy', inner(new T.CylinderGeometry(R, R, 6.4, 96, 8, true, from, to - from)), 0, 3.2, C);
  for (const [mid, width, y] of [[0, gap, 3.8], [PI, 0.115, 2.7]]) o.add('mossy', inner(new T.CylinderGeometry(R, R, 6.4 - y, 24, 2, true, mid - width, width * 2)), 0, y + (6.4 - y) / 2, C);
  o.add('mossy', inner(new T.SphereGeometry(R * 1.12, 96, 24, 0, PI * 2, 0, 1.105)), 0, 6.4 - R * 1.12 * Math.cos(1.105), C);
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * PI * 2, x = Math.sin(a) * (R + 0.65), z = Math.cos(a) * (R + 0.65);
    if (Math.abs(x) < (z > 0 ? 3.3 : 2)) continue;
    o.solid(x - 0.95, C + z - 0.95, x + 0.95, C + z + 0.95);
  }
  for (const s of [-1, 1]) o.solid(s * 1.25, C - R - 1.4, s * 3.4, C - R + 0.5);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + PI / 8, x = Math.sin(a) * 8.6, z = C + Math.cos(a) * 8.6, broken = i === 5;
    o.turn('slab', [[0, 0], [0.72, 0], [0.72, 0.3], [0.56, 0.42], [0.5, 0.5], [0.47, broken ? 1.5 : 6.2], [0.4, broken ? 1.7 : 6.4], [0.62, broken ? 1.72 : 6.7], [0, broken ? 1.5 : 7.6]], x, 0, z, 40);
    o.solid(x - 0.5, z - 0.5, x + 0.5, z + 0.5);
  }
  // The meteor: a cratered lump split by the light inside it.
  const rock = new T.IcosahedronGeometry(1.5, 24), { position } = rock.attributes, v = new T.Vector3();
  const lump = (p) => Math.sin(p.x * 3.1 + 1) * Math.sin(p.y * 2.7) * Math.sin(p.z * 3.7 + 2) * 0.24 + Math.sin(p.x * 9 + p.z * 7) * Math.sin(p.y * 11 + 1) * 0.045 - 0.3 * Math.exp(-((p.x - 0.7) ** 2 + (p.y - 0.8) ** 2 + (p.z - 0.6) ** 2) * 5);
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    v.multiplyScalar(1 + lump(v));
    position.setXYZ(i, v.x * 1.25, v.y * 0.95, v.z * 1.1);
  }
  rock.computeVertexNormals();
  const core = { t: { value: 0 }, power: { value: 1 } };
  const star = new T.MeshStandardMaterial({ color: 0x2a2530, roughness: 0.62, metalness: 0 });
  star.userData.surface = 'stone';
  star.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { starT: core.t, starP: core.power });
    shader.vertexShader = 'varying vec3 sp;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsp=position;');
    shader.fragmentShader = `varying vec3 sp;uniform float starT,starP;
      float sh(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
      float sn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(sh(i),sh(i+vec3(1,0,0)),f.x),mix(sh(i+vec3(0,1,0)),sh(i+vec3(1,1,0)),f.x),f.y),mix(mix(sh(i+vec3(0,0,1)),sh(i+vec3(1,0,1)),f.x),mix(sh(i+vec3(0,1,1)),sh(i+vec3(1,1,1)),f.x),f.y),f.z);}
      ` + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {float c=abs(sn(sp*2.6)-.5)+abs(sn(sp*5.3+4.)-.5)*.4;float line=smoothstep(.09,.0,c);
      totalEmissiveRadiance+=vec3(1.4,.35,3.4)*line*starP*(.65+.35*sin(starT*2.+sp.y*3.));}`);
  };
  star.customProgramCacheKey = () => 'fallen-star';
  const meteor = new T.Mesh(rock, star);
  o.place(meteor, 0, 0.9, C - 6.4);
  o.solid(-1.7, C - 8, 1.7, C - 4.9, 2.2);
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4, r = 2 + ((i * 0.77) % 1.8), s = 0.12 + 0.3 * Math.abs(Math.sin(i * 3.3));
    o.add('slab', new T.IcosahedronGeometry(s, 2), Math.sin(a) * r, s * 0.3, C - 6.4 + Math.cos(a) * r * 0.8, i, i * 0.7, 0, 1, 0.7, 1.2);
  }
  // Crystal that has grown out of the walls towards it.
  const crystal = new T.MeshStandardMaterial({ color: 0x7a45c8, roughness: 0.12, emissive: 0x4a12a8, emissiveIntensity: 0.9 });
  crystal.userData.surface = 'glass';
  const shard = new T.CylinderGeometry(0.02, 0.11, 1, 6, 1).translate(0, 0.5, 0);
  for (let i = 0; i < 70; i++) {
    const a = i * 0.7 + Math.sin(i) * 0.3, near = i % 3 === 0, r = near ? 2.3 : R - 0.25;
    if (!near && (Math.abs(Math.sin(a)) < 0.3)) continue;
    o.add(crystal, shard, Math.sin(a) * r, near ? 0 : 0.3 + ((i * 1.3) % 3.8), (near ? C - 6.4 : C) + Math.cos(a) * r, a + (near ? 0 : PI), (near ? 0.5 : 1.35) + 0.4 * Math.sin(i * 5), 0, 1 + Math.sin(i), 0.35 + 0.8 * Math.abs(Math.sin(i * 2.1)), 1 + Math.sin(i));
  }
  // The way on, barred until it is dead.
  const bars = o.piece((k) => {
    for (let i = 0; i < 10; i++) k.rod('rust', -1.13 + i * 0.25, 1.35, 0, 0.026, 2.7);
    for (const y of [0.3, 1.4, 2.5]) k.box('rust', 0, y, 0, 2.5, 0.07, 0.03, 0.01);
  }, 0, 0, C - R - 0.25);
  const seal = o.solid(-1.3, C - R - 0.4, 1.3, C - R - 0.1);
  // --- Service passage and station -------------------------------------------------------
  const P0 = C - R, P1 = -29, S0 = -29, S1 = -43;
  o.floor('tile', -1.3, P1, 1.3, P0);
  o.roof('slab', -1.3, P1, 1.3, P0, 2.75);
  for (const s of [-1, 1]) o.wall('tile', s * 1.35, P1, s * 1.35, P0, { h: 2.75, thick: 0.12 });
  tube(o, 0, 2.66, -26.5, 1.6, 'z');
  const EDGE = -36;
  o.floor('tile', -17, EDGE, 17, S0);
  o.roof('slab', -17, S1, 17, S0, 4.2);
  o.wall('tile', -17, S0, -1.3, S0);
  o.wall('tile', 1.3, S0, 17, S0);
  o.wall('tile', -1.3, S0, 1.3, S0, { h: 1.5, y: 2.7, solid: false });
  o.wall('tile', -17, S1, -17, S0);
  o.wall('tile', 17, S1, 17, S0);
  o.wall('tile', -17, S1, 17, S1, { h: 5.4, y: -1.2 });
  o.box('slab', 0, -1.2, (EDGE + S1) / 2, 34, 0.1, EDGE - S1, 0);
  o.box('slab', 0, -0.6, EDGE - 0.06, 34, 1.2, 0.14, 0);
  o.box('hazard', 0, 0.004, EDGE + 0.4, 34, 0.012, 0.5, 0.002);
  for (let i = 0; i < 110; i++) o.turn('hazard', [[0, 0], [0.022, 0], [0.016, 0.008], [0, 0.009]], -16.8 + i * 0.307, 0.01, EDGE + 0.32 + (i % 2) * 0.16, 10);
  for (const y of [1.55, 2.95]) for (const s of [-1, 1]) {
    o.box('navy', s * 9.15, y, S0 - 0.11, 15.6, 0.12, 0.02, 0.003);
    if (s > 0) o.box('navy', 0, y, S1 + 0.11, 33.8, 0.12, 0.02, 0.003);
  }
  for (const [z, ry] of [[S0 - 0.12, PI], [S1 + 0.12, 0]]) for (const x of [-10.5, 10.5]) o.place(sign('HOLLOW PARK', { w: 4.4, h: 0.6, ink: '#e7e2d2', back: '#14233a', font: '500 104px Georgia', px: 1024 }), x, 2.25, z, ry);
  for (const z of [-37.4, -38.9]) {
    o.box('steel', 0, -1.02, z, 34, 0.14, 0.07, 0.01);
    o.box('steel', 0, -1.1, z, 34, 0.03, 0.16, 0.006);
  }
  for (let i = 0; i < 46; i++) o.box('rot', -16.7 + i * 0.74, -1.13, -38.15, 0.24, 0.1, 2.5, 0.014);
  for (let i = 0; i < 5; i++) {
    const x = -14 + i * 7;
    o.box('dark', x, 2.1, -33.4, 0.32, 4.2, 0.32, 0.02);
    for (const s of [-1, 1]) o.box('dark', x + s * 0.17, 2.1, -33.4, 0.04, 4.2, 0.42, 0.008);
    for (let j = 0; j < 9; j++) for (const s of [-1, 1]) o.ball('dark', x + s * 0.12, 0.3 + j * 0.45, -33.17, 0.018, 0.018, 0.012);
    o.solid(x - 0.2, -33.6, x + 0.2, -33.2);
    if (i < 4) {
      o.box('walnut', x + 3.5, 0.45, -30.1, 2, 0.05, 0.42, 0.012);
      o.box('walnut', x + 3.5, 0.76, -29.86, 2, 0.4, 0.04, 0.012, 0, -0.12);
      for (const s of [-0.85, 0.85]) o.box('dark', x + 3.5 + s, 0.22, -30.05, 0.05, 0.44, 0.4, 0.01);
      if (Math.abs(x + 3.5) > 2) o.solid(x + 2.5, -30.35, x + 4.5, -29.7, 0.9);
      tube(o, x + 3.5, 4.05, -32.6, 2.2, 'x', i === 2 ? 'enamel' : 'cold');
    }
  }
  // An R-something car, dark, with both doors on this side open.
  const X0 = -9, X1 = 7, D0 = EDGE - 0.12, D1 = EDGE - 2.75, doorsAt = [-5.5, 3.2];
  o.box('steel', (X0 + X1) / 2, -0.55, (D0 + D1) / 2, X1 - X0 - 0.6, 0.6, 2.2, 0.03);
  o.floor('rubber', X0, D1, X1, D0);
  o.box('steel', (X0 + X1) / 2, 2.78, (D0 + D1) / 2, X1 - X0, 0.4, D0 - D1 + 0.06, 0.16);
  o.roof('enamel', X0, D1, X1, D0, 2.5);
  for (const x of [X0, X1]) {
    o.wall('steel', x, D1, x, D0, { h: 2.6, thick: 0.1 });
    o.box('screen', x, 1.6, (D0 + D1) / 2, 0.12, 0.8, 0.9, 0.02);
  }
  o.wall('steel', X0, D1, X1, D1, { h: 0.95, thick: 0.08 });
  o.wall('steel', X0, D1, X1, D1, { h: 0.55, y: 1.98, thick: 0.08, solid: false });
  let at = X0;
  for (const d of [...doorsAt, X1 + 0.7]) {
    const end = Math.min(X1, d - 0.7);
    o.wall('steel', at, D0, end, D0, { h: 0.95, thick: 0.08 });
    o.wall('steel', at, D0, end, D0, { h: 0.55, y: 1.98, thick: 0.08, solid: false });
    for (let x = at; x <= end + 0.01; x += (end - at) / Math.max(1, Math.round((end - at) / 1.6))) o.box('steel', x, 1.45, D0, 0.12, 1.1, 0.09, 0.012);
    o.box('glass', (at + end) / 2, 1.46, D0, end - at, 1.05, 0.01, 0);
    at = d + 0.7;
  }
  for (const d of doorsAt) o.box('steel', d, 2.35, D0, 1.4, 0.4, 0.08, 0.01);
  o.box('hazard', (X0 + X1) / 2, 0.75, D0 + 0.045, X1 - X0, 0.09, 0.01, 0);
  o.box('glass', (X0 + X1) / 2, 1.46, D1, X1 - X0, 1.05, 0.01, 0);
  for (let i = 0; i < 9; i++) {
    const x = X0 + 1 + i * 1.75;
    o.box('hazard', x, 0.45, D1 + 0.3, 1.5, 0.06, 0.44, 0.02);
    o.box('hazard', x, 0.75, D1 + 0.09, 1.5, 0.5, 0.05, 0.02);
    o.rod('chrome', x + 0.8, 1.25, D1 + 0.55, 0.018, 2.5);
  }
  o.solid(X0, D1, X1, D1 + 0.5, 0.8);
  o.rod('chrome', (X0 + X1) / 2, 2.05, D1 + 0.6, 0.016, X1 - X0 - 0.4, 'x');
  for (let i = 0; i < 12; i++) o.add('chrome', new T.TorusGeometry(0.06, 0.008, 8, 28), X0 + 1.2 + i * 1.25, 1.92, D1 + 0.6);
  o.solid(-17, EDGE - 7, X0, EDGE);
  o.solid(X1, EDGE - 7, 17, EDGE);
  o.solid(X0, EDGE - 7, X1, D1 + 0.02);
  // Ticket booth, turnstiles and a stair choked with rubble.
  o.box('navy', -14.2, 0.55, -30.2, 2.6, 1.1, 1.7, 0.02);
  o.box('glass', -14.2, 1.6, -31.03, 2.4, 1, 0.012, 0);
  o.box('navy', -14.2, 2.3, -30.2, 2.7, 0.34, 1.8, 0.02);
  for (const s of [-1.28, 1.28]) o.box('navy', -14.2 + s, 1.6, -31, 0.08, 1.1, 0.08, 0.01);
  o.place(sign('TICKETS', { w: 1.3, h: 0.22, lit: 1.3, ink: '#ffd8a0', font: '500 110px Helvetica,Arial' }), -14.2, 2.31, -31.12, PI);
  o.solid(-15.6, -31.1, -12.8, -29.1);
  for (let i = 0; i < 5; i++) o.box('slab', 15.2, 0.1 + i * 0.2, -29.9 + i * 0.05, 2.8, 0.2, 1.7 - i * 0.25, 0.02);
  for (let i = 0; i < 44; i++) o.add('slab', new T.IcosahedronGeometry(0.16 + 0.3 * Math.abs(Math.sin(i * 2.3)), 1), 15.2 + 1.3 * Math.sin(i * 5.1), 0.3 + (i % 9) * 0.3, -29.7 - 0.8 * Math.abs(Math.cos(i * 3.1)) * (1 - (i % 9) / 10), i);
  o.solid(13.8, -31, 17, -29.1);
  for (let i = 0; i < 13; i++) o.rod('rust', 16.7, 0.35 + i * 0.32, -33, 0.016, 0.44, 'z', 14);
  for (const z of [-33.22, -32.78]) o.rod('rust', 16.7, 2.2, z, 0.022, 4.4);
  const lockers = shelf(o, 11.2, -29.5, 0, 2.2, 4, 'navy');
  for (let i = 0; i < 9; i++) {
    const [x, y, z] = lockers(i % 3, -0.8 + (i % 4) * 0.5);
    crate(o, x, y, z, 0.3, i, i % 2 ? 'olive' : 'rot');
  }
  o.solid(10.1, -29.8, 12.3, -29.1, 2);
  // What the last crew left in the train.
  const prize = o.piece((k) => {
    k.box('olive', 0, 0.2, 0, 1.3, 0.36, 0.5, 0.03);
    k.box('olive', 0, 0.42, -0.24, 1.32, 0.36, 0.05, 0.02, 0, -0.25);
    for (const s of [-0.45, 0.45]) k.box('steel', s, 0.24, 0.255, 0.1, 0.12, 0.02, 0.005);
    k.box('foam', 0, 0.385, 0, 1.2, 0.02, 0.42, 0.004);
  }, 0.6, 0, D1 + 0.95);
  const rifle = worldGun('M4', { ...blank(), optic: 3, muzzle: 2, magazine: 2, grip: 1, stock: 2, finish: '#d3a13a' });
  rifle.rotation.set(0, PI / 2, PI / 2);
  rifle.position.set(0.05, 0.42, 0);
  prize.add(rifle);
  o.solid(-0.1, D1 + 0.65, 1.3, D1 + 1.25, 0.6);

  // --- Light ---------------------------------------------------------------------------
  const tunnel = [o.light(2.1, 2.6, 26, 0xffb56a, 12, 7), o.light(-2, 2.3, 15, 0xffb56a, 10, 7), o.light(2, 2.3, 5, 0xffa050, 8, 6)];
  for (const [x, z] of [[2.42, 26], [-2.42, 15], [2.42, 5]]) {
    o.ball('warm', x, 2.36, z, 0.07, 0.1, 0.07);
    o.add('dark', new T.TorusGeometry(0.09, 0.012, 8, 28), x, 2.36, z, 0, PI / 2);
  }
  const heart = o.light(0, 2.4, C - 4.4, 0xa04dff, 60, 14), veil = [o.light(-7, 3, C + 1, 0x7a4dff, 70, 13), o.light(7, 3, C + 1, 0x5a6dff, 70, 13)];
  o.light(0, 2.4, -26.5, 0xd2e6ff, 9, 5);
  const station = [-10.5, -3.5, 3.5, 10.5].map((x, i) => o.light(x, 3.7, -32.6, 0xd6e8ff, i === 2 ? 0 : 24, 9));
  o.light(0.6, 2.1, EDGE - 1.4, 0xffd9a0, 10, 5);
  // Motes hanging in the violet light.
  const dustCount = 260, dust = new T.BufferGeometry();
  dust.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: dustCount * 3 }, (_, i) => (i % 3 === 1 ? Math.random() * 5 : (Math.random() - 0.5) * 20)), 3));
  const motes = new T.Points(dust, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: core.t },
    vertexShader: 'uniform float t;varying float a;void main(){vec3 p=position;p.y=mod(p.y+t*.16+sin(p.x*3.)*.2,5.5);p.xz+=vec2(sin(t*.4+p.y+position.x),cos(t*.33+position.z))*.3;vec4 q=modelViewMatrix*vec4(p,1.);a=.5+.5*sin(t*2.+position.x*7.);gl_PointSize=min(9.,26./-q.z);gl_Position=projectionMatrix*q;}',
    fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.1,.5,2.6),smoothstep(.5,0.,d)*a*.8);}',
  }));
  o.place(motes, 0, 0.1, C);
  o.finish();

  // --- What lives here ---------------------------------------------------------------------
  const lurker = starSpawn(w, o, { x: o.cx, z: C, r: R - 1.3 });
  // A pair of lights at the far end that is not lamps.
  const eyes = o.piece((k) => {
    for (const s of [-1, 1]) k.ball('violet', s * 0.075, 0, 0, 0.026, 0.02, 0.016);
  }, 0, 1.75, 2);
  let watch = 9, looted = false, taken = false, opened = false;
  const gun = worldGun('Gravity-9');
  gun.scale.setScalar(1.25);
  gun.visible = false;
  o.root.add(gun);
  o.spot('gear', 0.6, D1 + 1.2, 1.7, 'Open the gun case', () => {
    looted = true;
    rifle.visible = false;
    w.act('receive');
    g.armor = 75;
    g.meds = 3;
    g.coins += 2000;
    const line = w.acquire('M4', { build: { ...blank(), optic: 3, muzzle: 2, magazine: 2, grip: 1, stock: 2, finish: '#d3a13a' } });
    w.say(line + ' · Armor, medkits and 2,000 coins');
  }, () => !looted);
  o.spot('artifact', 0, C - 3.6, 2.2, 'Take GRAVITY-9', () => {
    taken = true;
    gun.visible = false;
    w.act('receive');
    w.sound.cue('toll');
    w.later(0.9, () => {
      w.acquire('Gravity-9');
      w.announce('Gravity-9', 'Lift them, then let go', 3.6);
    });
  }, () => lurker.state.mode === 'GONE' && !taken);
  return {
    ...o,
    entry: { x: 1.9, z: Z0 - 1.1, yaw: 0 },
    exits: [{ x: 2.2, z: Z0 - 0.6, reach: 1.2 }, { x: 16.4, z: -33, reach: 1.5 }],
    exitTitle: 'Climb to the street',
    get locked() {
      return lurker.active ? 'Not while it’s watching' : '';
    },
    tone: [0xa8b8b0, 0x2a2f2c, 0.16],
    torch: 34,
    step: 'step',
    get hi() {
      return w.p.z < C + R + 1 && w.p.z > C - R ? 9 : 4.2;
    },
    boss: lurker,
    residents: [[1.8, 17, 'slow'], [-1.9, 10, 'medium'], [1.7, 3, 'green'], [-6, -32, 'police'], [5.2, -34, 'slow'], [9.6, -31.6, 'medium'], [-11, -34, 'woman'], [-4, EDGE - 1.3, 'scary'], [4.6, EDGE - 1.3, 'medium']].map(([x, z, kind]) => ({ x: o.cx + x, z: o.cz + z, kind })),
    update(dt, t, camera) {
      flow.t.value = core.t.value = t;
      const alive = lurker.state.mode !== 'GONE';
      core.power.value += ((alive ? 0.9 + 0.5 * Math.sin(t * 1.7) * (lurker.active ? 1 : 0.4) : 0.25) - core.power.value) * Math.min(1, dt * 2);
      o.dim(heart, core.power.value);
      for (const l of veil) o.dim(l, 0.3 + core.power.value * 0.6);
      tunnel.forEach((l, i) => o.dim(l, 0.85 + 0.15 * Math.sin(t * (7 + i * 2)) * (Math.sin(t * 0.7 + i) > 0.6 ? -4 : 1)));
      o.dim(station[1], Math.sin(t * 3.1) * Math.sin(t * 11) > 0.6 ? 0.2 : 1);
      // The eyes keep their distance, then are simply gone.
      const depth = w.p.z;
      eyes.visible = alive && lurker.state.mode === 'SLEEP' && depth > 7 && Math.sin(t * 0.9) > -0.93;
      eyes.position.z = Math.min(depth - 12, 3) + Math.sin(t * 0.4);
      eyes.position.x = Math.sin(t * 0.53) * 0.3;
      if (eyes.visible && (watch -= dt) < 0) {
        watch = 7 + Math.random() * 7;
        w.sound('rasp', o.at(0, eyes.position.z), 0.6);
      }
      lurker.update(dt, t, camera);
      if (!alive && !opened) {
        opened = true;
        seal.disabled = true;
        w.sound.cue('creak');
      }
      if (opened && bars.position.y < 2.75) bars.position.y = Math.min(2.75, bars.position.y + dt * 1.1);
      gun.visible = !alive && !taken;
      if (gun.visible) {
        gun.position.set(0, 1.35 + 0.08 * Math.sin(t * 1.4), C - 4.35);
        gun.rotation.set(0.15 * Math.sin(t * 0.9), t * 0.7, 0.2);
        w.warp(gun.getWorldPosition(v), 0.42, 0.8);
      }
    },
    reset() {
      looted = taken = opened = false;
      rifle.visible = true;
      bars.position.y = 0;
      seal.disabled = false;
      lurker.reset();
    },
    get state() {
      return { boss: lurker.state.mode, hp: lurker.state.hp, looted, taken };
    },
  };
}
