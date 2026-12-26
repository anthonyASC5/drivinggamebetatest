import * as T from 'three';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { reconstruction } from './depth.js';

// Deterministic eight-sample Halton (2,3) sequence, in pixel units.
const offsets = [
  [0, -0.167],
  [-0.25, 0.167],
  [0.25, -0.389],
  [-0.375, -0.056],
  [0.125, 0.278],
  [-0.125, -0.278],
  [0.375, 0.056],
  [-0.4375, 0.389],
];
// A rigid-body reprojection for the car supplements camera motion.
// Its oriented bounds conservatively approximate the visible body pixels.
export const velocity = `
  uniform mat4 previousVP,carInverse,previousCar;
  vec4 reproject(vec3 viewPoint){
    vec4 world=cameraWorld*vec4(viewPoint,1.);
    vec4 local=carInverse*world;
    if(local.y>.055 && local.y<1.36 && abs(local.x)<1.13 && abs(local.z)<2.34)
      world=previousCar*local;
    return previousVP*world;
  }`;
const resolve =
  reconstruction +
  velocity +
  `
  uniform sampler2D currentFrame,history;
  uniform vec2 resolution;
  uniform float valid;
  varying vec2 vUv;
  void main(){
    float depth=texture2D(depths,vUv).x;
    vec3 p=viewAt(vUv,depth);
    vec3 color=texture2D(currentFrame,vUv).rgb;
    gl_FragColor=vec4(color,-p.z);
    if(valid<.5)return;
    vec4 old=reproject(p);
    vec2 uv=old.xy/old.w*.5+.5;
    if(old.w<=0.||any(greaterThan(abs(uv-.5),vec2(.5))))return;
    vec4 prev=texture2D(history,uv);
    if(abs(prev.a-old.w)>max(.09,.025*old.w))return;
    vec3 lo=color,hi=color;
    for(int i=0;i<4;i++){
      vec2 delta=(i<2?vec2(1.,0.):vec2(0.,1.))*(i%2==0?1.:-1.);
      vec3 c=texture2D(currentFrame,vUv+delta/resolution).rgb;
      lo=min(lo,c);hi=max(hi,c);
    }
    // Reject newly uncovered pixels, limit ghosts at moving silhouettes.
    vec3 clamped=clamp(prev.rgb,lo,hi);
    float movement=length((uv-vUv)*resolution);
    float trust=.87-.45*smoothstep(1.,16.,movement);
    gl_FragColor.rgb=mix(color,clamped,trust);
  }`;

export function antialias(camera, s, hdr, pass, target, draw, renderer) {
  let index = 0,
    valid = false,
    smaa,
    active = false;
  const a = target(),
    b = target(),
    projection = new T.Matrix4();
  const history = { value: null },
    currentFrame = { value: null },
    good = { value: 0 };
  const temporal = pass(resolve, { history, currentFrame, valid: good });
  function resize(w, h) {
    valid = false;
    a.setSize(w, h);
    b.setSize(w, h);
    smaa?.setSize(w, h);
  }
  function begin() {
    active = s.debug === 'Beauty' && s.aa === 'Temporal' && hdr;
    projection.copy(camera.projectionMatrix);
    if (!active) return;
    const [x, y] = offsets[index % 8];
    camera.projectionMatrix.elements[8] += (2 * x) / a.width;
    camera.projectionMatrix.elements[9] += (2 * y) / a.height;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  function apply(source) {
    if (active) {
      const dest = index % 2 ? a : b;
      history.value = index % 2 ? b.texture : a.texture;
      currentFrame.value = source.texture;
      good.value = +valid;
      draw(temporal, dest);
      valid = true;
      index++;
      return dest.texture;
    }
    valid = false;
    if (s.debug !== 'Beauty') return source.texture;
    if (!smaa) {
      smaa = new SMAAPass(a.width, a.height);
      if (!hdr) {
        smaa.edgesRT.texture.type = T.UnsignedByteType;
        smaa.weightsRT.texture.type = T.UnsignedByteType;
      }
      smaa.clear = true;
    }
    smaa.render(renderer, a, source);
    return a.texture;
  }
  return {
    begin,
    resize,
    apply,
    reset() {
      valid = false;
    },
    end() {
      camera.projectionMatrix.copy(projection);
      camera.projectionMatrixInverse.copy(projection).invert();
    },
    dispose() {
      smaa?.dispose();
    },
  };
}
