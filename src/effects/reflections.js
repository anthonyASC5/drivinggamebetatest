import * as T from 'three';
import { reconstruction } from './depth.js';
import { roadLand, roadSurface, roadUniforms } from './Road.js';

// Floating-point panorama with a horizon, tower silhouettes and area-light strips.
export function probe(renderer, day) {
  const w = 512,
    h = 256,
    buf = new Float32Array(w * h * 4);
  for (let x = 0; x < w; x++)
    for (let y = 0; y < h; y++) {
      const u = x / w,
        v = y / h - 0.5,
        tower = 0.03 + 0.135 * Math.abs(Math.sin(Math.floor(u * 36) * 354));
      let rgb =
        v < 0
          ? [0.065, 0.071, 0.09]
          : v < tower
            ? [0.069, 0.096, 0.149]
            : [0.28, 0.47, 0.91].map((c) => c * (1.67 - 2.8 * v));
      if (v > 0 && v < tower && (x % 27 < 2 || (y % 13 === 0 && x % 13 < 7))) rgb = [2.4, 1.76, 1.22];
      if (v >= tower && v < tower + 0.015) rgb = [2.75, 2.8, 3];
      if (v > 0.19 && v < 0.205 && x % 117 < 58) rgb = [2, 2.2, 2.5];
      if (v > 0.22 && v < 0.26 && Math.abs(u - 0.36) < 0.045) rgb = [6, 4, 2];
      const i = (x + y * w) * 4;
      for (let j = 0; j < 3; j++) buf[i + j] = rgb[j] * (day ? 2 : 1);
      buf[i + 3] = 1;
    }
  const texture = new T.DataTexture(buf, w, h, T.RGBAFormat, T.FloatType);
  texture.mapping = T.EquirectangularReflectionMapping;
  texture.needsUpdate = true;

  const generator = new T.PMREMGenerator(renderer);
  const target = generator.fromEquirectangular(texture);
  generator.dispose();
  texture.dispose();
  return target;
}

export function wetRoad(renderer, scene, camera, world, target, s, shared) {
  const mirror = new T.PerspectiveCamera(),
    look = new T.Vector3(),
    planes = [new T.Plane(new T.Vector3(0, 1, 0), -0.035)];
  const noPlanes = [];
  const uniforms = {
    mirrorMap: { value: target.texture },
    paving: { value: world.noise },
    reflectionVP: { value: new T.Matrix4() },
    wetEnabled: { value: 1 },
    sunUp: { value: 0 },
    ...shared,
    wave: { value: 0 },
    lampData: { value: world.lights.shafts },
  };
  // Replaces whatever was hooked in before, so it is due for tuning again.
  Object.assign(world.road.material, { onBeforeCompile: (shader) => roadSurface(shader, uniforms), customProgramCacheKey: () => 'road' });
  world.road.material.userData.localLighting = false;
  return (t) => {
    uniforms.wave.value = t;
    uniforms.rainfall.value = +s.rain;
    // One mirror pass serves both surfaces. Inside the park it follows the
    // fountain's water level, and hands back to the road beyond the kerb.
    const { park } = world,
      edge = Math.max(Math.abs(camera.position.x - park.x), Math.abs(camera.position.z - park.z)) - park.half,
      pond = edge < 6;
    const level = pond ? park.water + park.ground : 0;
    uniforms.wetEnabled.value = s.planar ? (pond ? 0 : T.MathUtils.smoothstep(edge, 6, 12)) : 0;
    park.mirror.map.value = target.texture;
    park.mirror.strength.value = s.planar ? 1 - T.MathUtils.smoothstep(edge, 1, 6) : 0;
    planes[0].constant = pond ? -level + 0.02 : -0.035;
    uniforms.sunUp.value = scene.userData.daylight ?? 0;
    if (!s.planar) return;
    mirror.position.copy(camera.position);
    mirror.position.y = 2 * level - mirror.position.y;
    camera.getWorldDirection(look);
    look.y *= -1;
    mirror.up.set(0, -1, 0);
    mirror.lookAt(look.add(mirror.position));
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    mirror.updateMatrixWorld();
    uniforms.reflectionVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    park.mirror.vp.value.copy(uniforms.reflectionVP.value);
    renderer.clippingPlanes = planes;
    world.road.visible = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, mirror);
    world.road.visible = true;
    renderer.clippingPlanes = noPlanes;
  };
}

// Explicit road material mask, with geometric normals from view-position derivatives elsewhere.
export const reflectShader =
  reconstruction +
  roadLand +
  `
uniform sampler2D colorTex;
uniform mat4 projection;
uniform float showNormals;
varying vec2 vUv;
void main(){
 float d=texture2D(depths,vUv).x;
 vec3 p=viewAt(vUv,d);
 vec3 world=(cameraWorld*vec4(p,1.)).xyz;
 vec3 n=normalize(cross(dFdx(p),dFdy(p)));
 bool road=abs(world.y)<.008&&abs(world.x)<305.&&abs(world.z)<305.;
 float rough=1.;
 if(road){
   rough=mix(1.,.06,water(wearing(world.xz),texture2D(roadO,world.xz*.333).b,world.xz).x);
   n=vec3(0.,1.,0.)*mat3(cameraWorld);
 }
 if(showNormals>.5){gl_FragColor=vec4(d>.99999?vec3(0.):n*.5+.5,1.);return;}
 gl_FragColor=vec4(0.);
 if(rough>.62||p.z< -65.)return;
 vec3 r=reflect(normalize(p),normalize(n));
 float t=.1,prev=0.;
 for(int i=0;i<42;i++){
   t+=.13+t*.116;
   vec3 q=p+r*t;
   vec4 clip=projection*vec4(q,1.);
   vec2 uv=clip.xy/clip.w*.5+.5;
   if(q.z>=-.1||any(greaterThan(abs(uv-.5),vec2(.5))))break;
   float gap=-q.z-linearZ(texture2D(depths,uv).x);
   if(gap>0.&&gap<.27+t*.135){
     float hi=t,lo=prev;
     for(int j=0;j<5;j++){
       float mid=(hi+lo)*.5;
       vec3 m=p+r*mid;
       vec4 c=projection*vec4(m,1.);
       uv=c.xy/c.w*.5+.5;
       gap=-m.z-linearZ(texture2D(depths,uv).x);
       if(gap>0.)hi=mid;else lo=mid;
     }
     vec2 edge=min(uv,1.-uv);
     float alpha=smoothstep(0.,.12,min(edge.x,edge.y))*(1.-smoothstep(.3,.62,rough))*(1.-smoothstep(.08,.35,abs(gap)))*(1.-smoothstep(35.,65.,t))*(1.-smoothstep(24.,65.,-p.z));
     vec2 o=rough*vec2(.002,.007);
     gl_FragColor=vec4((texture2D(colorTex,uv).rgb*2.+texture2D(colorTex,uv+o).rgb+texture2D(colorTex,uv-o).rgb)*.25,alpha);
     return;
   }
   prev=t;
 }
}`;
