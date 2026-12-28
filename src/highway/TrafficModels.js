import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { catalog, prototype } from '../systems/Fleet.js';
import { flatten } from '../systems/Models.js';
import { lens, lorry, pickup } from './Lorries.js';
import { shared } from './Shaders.js';

// The city's cars, boiled down for a crowd: one mesh and one draw per kind and
// distance. Every vertex knows what it is made of, and each car carries its own
// paint and lamp signals.
//          colour, roughness, metalness
const PART = { paint: 0, trim: 1, glass: 2, head: 3, tail: 4, chrome: 5, white: 6, beacon: 7 };
const kinds = {
  Paint: [PART.paint, 0xffffff], Module: [PART.white, 0xd9dbd6], Glass: [PART.glass, 0x10161a], Head: [PART.head, 0xffffff], Tail: [PART.tail, 0xff2010], Chrome: [PART.chrome, 0xb8bdc2], Rim: [PART.chrome, 0x9a9ea3],
  Rubber: [PART.trim, 0x0b0b0c], Trim: [PART.trim, 0x0d0e10], Interior: [PART.trim, 0x121214], White: [PART.white, 0xc9c8c2], Brass: [PART.chrome, 0x9a6a24], Amber: [PART.white, 0xa85a0c], Blue: [PART.beacon, 0x2040ff], Red: [PART.beacon, 0xff2020],
};
function attributes(g, part, color) {
  const n = g.attributes.position.count, look = new Float32Array(n * 4), c = new T.Color(color);
  for (let i = 0; i < n; i++) look.set([c.r, c.g, c.b, part], i * 4);
  g.setAttribute('look', new T.BufferAttribute(look, 4));
  g.deleteAttribute('uv');
  return g;
}
// Snap vertices to a grid and drop the triangles that collapse. Parts are kept
// apart, so lamps and glass survive at any distance.
function coarsen(g, cell) {
  const { position: P, normal: N, look: L } = g.attributes, ids = new Map(), p = [], n = [], l = [], count = [], idx = [], map = new Int32Array(P.count);
  for (let i = 0; i < P.count; i++) {
    const part = L.getW(i), size = part === PART.trim ? cell * 1.6 : part === PART.head || part === PART.tail ? cell * 0.7 : cell, face = Math.round(N.getX(i) * 0.9) * 9 + Math.round(N.getY(i) * 0.9) * 3 + Math.round(N.getZ(i) * 0.9), key = `${Math.round(P.getX(i) / size)},${Math.round(P.getY(i) / size)},${Math.round(P.getZ(i) / size)},${part},${face}`;
    let id = ids.get(key);
    if (id === undefined) {
      ids.set(key, (id = count.length));
      count.push(0);
      p.push(0, 0, 0);
      n.push(0, 0, 0);
      l.push(L.getX(i), L.getY(i), L.getZ(i), part);
    }
    count[id]++;
    p[id * 3] += P.getX(i);
    p[id * 3 + 1] += P.getY(i);
    p[id * 3 + 2] += P.getZ(i);
    n[id * 3] += N.getX(i);
    n[id * 3 + 1] += N.getY(i);
    n[id * 3 + 2] += N.getZ(i);
    map[i] = id;
  }
  count.forEach((c, i) => {
    for (let k = 0; k < 3; k++) p[i * 3 + k] /= c;
    const q = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) n[i * 3 + k] /= q;
  });
  const seen = new Set();
  for (let i = 0; i < g.index.count; i += 3) {
    const a = map[g.index.getX(i)], b = map[g.index.getX(i + 1)], c = map[g.index.getX(i + 2)];
    if (a === b || b === c || a === c) continue;
    const key = [a, b, c].sort((x, y) => x - y).join();
    if (seen.has(key)) continue;
    seen.add(key);
    idx.push(a, b, c);
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  out.setAttribute('look', new T.Float32BufferAttribute(l, 4));
  out.setIndex(idx);
  return out;
}
// Only modelled bodies are used: the city's scanned cars, a pickup cut from the
// Tahoe, and the working vehicles in Lorries.js.
export const fleet = [
  // name, share of traffic, how eagerly it drives, paints, body it is made from
  ['Audi', 11, 1.02], ['Saloon', 15, 1, null, 'Taxi'], ['Taxi', 7, 1.03, ['#f2a90f']], ['Tahoe', 11, 0.99], ['Pickup', 10, 0.97, null, 'Tahoe'],
  ['Audi R8', 2.4, 1.16], ['Lamborghini', 0.8, 1.18], ['Police', 1.2, 1.04, ['#e9ebee']],
  ['Van', 9, 0.95, ['#e6e7e4', '#dcdedc', '#c9cbca', '#30465e', '#6d1f1c', '#1c1f22']], ['Box Truck', 6, 0.88, ['#e8e8e4', '#c0392b', '#2c5f8a', '#d9a11e']], ['Semi', 5, 0.86, ['#8c1c1a', '#20406b', '#e6e6e2', '#25282c', '#2f5a3c']], ['Bus', 2.4, 0.87, ['#e4e6e4', '#1d4f86', '#b3261f']],
];
const HEAVY = ['Van', 'Box Truck', 'Semi', 'Bus'];
export const paints = ['#c9ccce', '#e7e8e6', '#1a1c1f', '#4a4e53', '#7b7f84', '#22344f', '#5a1a1c', '#8a8172', '#2f4438', '#b9b3a5', '#0f1012', '#8f1d1b', '#31536e', '#d8d9d7'];

export function trafficMaterial(gloss) {
  const m = gloss
    ? new T.MeshPhysicalMaterial({ color: 0xffffff, clearcoat: 1, clearcoatRoughness: 0.06, roughness: 0.4, metalness: 0 })
    : new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0 });
  Object.assign(m.userData, { surface: null });
  m.customProgramCacheKey = () => 'traffic' + gloss;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { night: shared.night, clock: shared.clock, haze: shared.haze });
    // signal: brake, left and right indicators as one number; and tunnel cover.
    shader.vertexShader =
      'attribute vec4 look;attribute vec4 paint;attribute vec2 signal;varying vec4 vLook;varying vec3 vPaint_;varying vec2 vSignal;varying vec3 vBody,vBodyN;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook=look;vPaint_=paint.rgb;vSignal=signal;vBody=position;vBodyN=normal;');
    shader.fragmentShader =
      `varying vec4 vLook;varying vec3 vPaint_;varying vec2 vSignal;varying vec3 vBody,vBodyN;uniform float night,clock;
float part;
` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `part=floor(vLook.w+.5);
      diffuseColor.rgb=part<.5?vPaint_*.72:vLook.rgb;
      // Road film along the sills.
      float film=smoothstep(.75,.2,vBody.y)*.55;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.06,.052,.044),part<.5||part>5.5?film:0.);`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=part<.5?.34+film*.4:part<1.5?.82:part<2.5?.07:part<4.5?.2:part<5.5?.26:.5;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=part>4.5&&part<5.5?.92:part<.5?.3:0.;')
        .replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat*=part<.5?1.-film:part>1.5&&part<2.5?1.:0.;
      #endif`,
        )
        .replace(
          '#include <opaque_fragment>',
          `float bits=floor(vSignal.x+.5),brake=mod(bits,2.),lefty=mod(floor(bits/2.),2.),righty=mod(floor(bits/4.),2.);
      float blink=step(.5,fract(clock*1.5)),mine=step(.55,abs(vBody.x))*(vBody.x<0.?lefty:righty)*blink;
      // Paint keeps some of the sky in it even under one weak lamp.
      float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      if(part<.5||(part>1.5&&part<2.5))outgoingLight+=mix(vec3(.34,.4,.48),vec3(.032,.032,.04),night)*rim*(part<.5?.35:.7);
      outgoingLight*=mix(1.,mix(.9,.3,1.-night),vSignal.y);
      outgoingLight+=diffuseColor.rgb*vec3(.5,.45,.37)*vSignal.y*(.4+.6*max(0.,vBodyN.y));
      if(part>2.5&&part<3.5)outgoingLight=mix(vec3(.5,.52,.55)*(1.-night*.6),vec3(5.2,5.,4.5),mix(.12,1.,max(night,vSignal.y)));
      if(part>3.5&&part<4.5)outgoingLight=vec3(1.,.022,.012)*(mix(.16,1.5,max(night,vSignal.y))+brake*6.);
      if((part>2.5&&part<4.5)&&mine>.5)outgoingLight=vec3(5.,1.75,.06);
      if(part>6.5)outgoingLight*=.4;
      #include <opaque_fragment>`,
        );
  };
  return m;
}
// Three levels of detail for each kind: near, middle and a silhouette.
export function* models() {
  const list = [];
  for (const [name, share, pace, colors, from = name] of fleet) {
    let g, size, plain;
    if (HEAVY.includes(name)) {
      ({ g, size } = lorry(name, attributes, PART, 1));
      yield;
      ({ g: plain } = lorry(name, attributes, PART, 0));
    }
    else {
      const source = prototype(from), spec = catalog[from];
      if (!source) continue;
      const parts = [];
      source.updateMatrixWorld(true);
      source.traverse((o) => {
        if (!o.isMesh || o.name === 'Livery') return;
        // The plain saloon leaves the taxi's roof sign behind.
        if (name === 'Saloon' && /^Lightbar/.test(o.name)) return;
        const [part, color] = kinds[o.material.name] ?? [PART.trim, o.material.color?.getHex() ?? 0x333333];
        let piece = attributes(flatten(o, source), part, color);
        if (from === 'Tahoe') piece = lens(piece, part, spec);
        parts.push(...[piece].flat());
      });
      if (name === 'Pickup') pickup(parts, attributes, PART);
      g = mergeGeometries(parts);
      parts.forEach((p) => p.dispose());
      size = { w: spec.w, l: spec.l, h: name === 'Pickup' ? 1.9 : spec.h };
      yield;
    }
    const near = g;
    yield;
    const mid = plain ?? coarsen(g, 0.034);
    yield;
    const far = coarsen(mid, plain ? 0.16 : 0.11);
    list.push({ name, share, pace, colors: colors ?? paints, ...size, lods: [near, mid, far], heavy: HEAVY.includes(name) });
    yield;
  }
  return list;
}
