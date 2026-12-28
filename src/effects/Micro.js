import * as T from 'three';
import { fbm, hash, noise } from '../Textures.js';

// What every surface is made of, and the grain you see when you get close.
// Each class sets how its fine relief, roughness and reflectance behave; one
// tiling texture supplies the pattern, projected along the dominant axis so no
// model needs special UVs.
//          tiles/m  relief(mm) roughness± tint±  F0
const classes = {
  concrete: [3.2, 0.9, 0.16, 0.2, 0.04],
  stone: [2.4, 0.4, 0.14, 0.12, 0.045],
  plaster: [4, 0.45, 0.1, 0.09, 0.036],
  rubber: [9, 0.2, 0.14, 0.16, 0.03],
  metal: [6, 0.05, 0.11, 0.08, 0.04],
  polish: [6, 0, 0.035, 0, 0.04],
  painted: [5, 0.06, 0.2, 0.08, 0.045],
  plastic: [14, 0.1, 0.12, 0.05, 0.042],
  wood: [5, 0.22, 0.16, 0.12, 0.04],
  cloth: [16, 0.3, 0.05, 0.13, 0.034],
  skin: [26, 0.12, 0.17, 0.05, 0.028],
  glass: [1.6, 0, 0.09, 0, 0.043],
  leaf: [8, 0.2, 0.16, 0.12, 0.04],
  coat: [3, 0.0, 0.05, 0, 0.04],
};
const named = [
  [/rubber|tyre|tire|tape/i, 'rubber'], [/glass|window|lens/i, 'glass'], [/^paint$/i, 'coat'], [/chrome|steel|silver|machined|brass|rim|bright|edge|exhaust|caliper|reflector|iron/i, 'metal'],
  [/skin|wet|nail|beak|scale/i, 'skin'], [/cloth|hair|feather|interior|cabin|floor/i, 'cloth'], [/wood|ash/i, 'wood'], [/plastic|poly|trim|carbon|module|white|green|detail|badge/i, 'plastic'],
  [/concrete|stone|stucco|ceramic/i, 'concrete'], [/eye|livery/i, null],
];
function classify(m, o) {
  const { surface } = m.userData;
  if (surface !== undefined) return surface;
  for (const [re, kind] of named) if (re.test(m.name)) return kind;
  if (o?.isSkinnedMesh) return m.roughness < 0.45 ? null : 'cloth';
  if (m.transparent) return m.roughness < 0.2 ? 'glass' : null;
  if (m.metalness > 0.45) return 'metal';
  if (m.map && !m.normalMap) return null;
  return m.roughness < 0.5 ? 'plastic' : m.normalMap ? 'concrete' : 'painted';
}
// Half-metals do not exist, and they are what made walls and trim look moulded.
// Anything below a real metal goes back to a dielectric with an honest gloss.
function correct(m, kind) {
  if (m.userData.exact) return;
  const metal = kind === 'metal';
  if (metal) m.metalness = m.metalnessMap ? Math.max(m.metalness, 0.8) : Math.max(m.metalness, 0.9);
  else if (kind !== 'coat') m.metalness = 0;
  const floor = { concrete: 0.82, plaster: 0.88, rubber: 0.86, cloth: 0.84, plastic: 0.36, painted: 0.52, skin: 0.4, leaf: 0.56 }[kind];
  if (floor && m.roughness < floor && !m.roughnessMap && !m.name.match(/wet|nail|beak/i)) m.roughness = floor + (m.roughness - floor) * 0.25;
}
let grain;
function texture() {
  if (grain) return grain;
  const n = 256, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n, v = y / n, i = (x + y * n) * 4, speck = hash(x, y, 9), pit = noise(u * 64, v * 64, 64, 3) > 0.83 ? 0.4 : 0;
      const h = 0.45 * noise(u * 128, v * 128, 128, 5) + 0.35 * noise(u * 48, v * 48, 48, 2) + 0.2 * speck - pit;
      data[i] = 255 * Math.min(1, Math.max(0, h));
      data[i + 1] = 255 * fbm(u, v, 6, 5, 4);
      data[i + 2] = 255 * noise(u * 7, v * 200, 200, 6);
      data[i + 3] = 255;
    }
  grain = new T.DataTexture(data, n, n);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.minFilter = T.LinearMipmapLinearFilter;
  grain.magFilter = T.LinearFilter;
  grain.generateMipmaps = true;
  grain.needsUpdate = true;
  return grain;
}
export function micro(m, o) {
  const kind = classify(m, o);
  if (kind === null) return false;
  correct(m, kind);
  m.userData.micro = classes[kind === 'metal' && m.roughness < 0.2 ? 'polish' : kind];
  return true;
}
export function microShader(m, shader) {
  const [scale, relief, rough, tint, f0] = m.userData.micro;
  Object.assign(shader.uniforms, { microTex: { value: texture() }, microA: { value: new T.Vector4(scale, relief * 0.001, rough, tint) }, microF: { value: f0 }, envBoost: { value: m.envMapIntensity } });
  // The renderer ignores a material's own envMapIntensity when the environment
  // comes from the scene, so gloss is scaled here instead.
  const ibl = T.ShaderChunk.envmap_physical_pars_fragment, at = ibl.indexOf('getIBLRadiance');
  shader.vertexShader = shader.vertexShader.replace(
    'void main() {',
    `varying vec3 vMicro,vMicroN;
void main() {
  vec3 microSize=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
  #ifdef USE_INSTANCING
    microSize*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  #endif
  vMicro=position*microSize;vMicroN=normal;`,
  );
  shader.fragmentShader =
    'uniform sampler2D microTex;uniform vec4 microA;uniform float microF,envBoost;varying vec3 vMicro,vMicroN;\n' +
    shader.fragmentShader
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
      vec3 microAxis=abs(vMicroN);
      vec2 microUv=(microAxis.x>microAxis.y&&microAxis.x>microAxis.z?vMicro.zy:microAxis.y>microAxis.z?vMicro.xz:vMicro.xy)*microA.x;
      vec2 microDx=dFdx(microUv),microDy=dFdy(microUv);
      // The axis flips along edges; a runaway derivative there means no detail.
      float microNear=(1.-smoothstep(3.5,10.,length(vViewPosition)))*step(max(dot(microDx,microDx),dot(microDy,microDy)),.09);
      vec3 microT=vec3(.5);
      if(microNear>0.){
        microT=textureGrad(microTex,microUv,microDx,microDy).rgb;
        float smear=textureGrad(microTex,microUv*.23,microDx*.23,microDy*.23).g;
        roughnessFactor=clamp(roughnessFactor+((microT.g-.47)*1.1+(smear-.47)*1.5)*microA.z*microNear*2.,.035,1.);
        diffuseColor.rgb*=1.+(microT.r-.42)*microA.w*microNear*1.6;
      }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
      if(microNear>0.&&microA.y>0.){
        vec2 lift=vec2(textureGrad(microTex,microUv+microDx,microDx,microDy).r,textureGrad(microTex,microUv+microDy,microDx,microDy).r)-microT.r;
        lift*=microA.y*microNear;
        vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);
        float area=dot(sx,r1)*faceDirection;
        vec3 slope=sign(area)*(lift.x*r1+lift.y*r2);
        float most=abs(area)*.75;
        slope*=min(1.,most/max(length(slope),1e-12));
        normal=normalize(abs(area)*normal-slope);
      }`,
      )
      .replace('#include <envmap_physical_pars_fragment>', ibl.slice(0, at) + ibl.slice(at).replace('envMapColor.rgb * envMapIntensity', 'envMapColor.rgb * envMapIntensity * envBoost'))
      .replace('#include <lights_physical_fragment>', T.ShaderChunk.lights_physical_fragment.replace('mix( vec3( 0.04 )', 'mix( vec3( microF )').replace('vec3( 0.04 )', 'vec3( microF )'));
}
