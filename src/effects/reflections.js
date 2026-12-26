import * as T from 'three';
import { reconstruction } from './depth.js';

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

export function wetRoad(renderer, scene, camera, world, target, s) {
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
    ripple: { value: 0 },
    wave: { value: 0 },
    lampData: { value: world.lights.shafts },
  };
  world.road.material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      'varying vec3 street;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
      #include <worldpos_vertex>
      street=(modelMatrix*vec4(position,1.)).xyz;`,
      );
    shader.fragmentShader =
      `
    varying vec3 street;
    uniform sampler2D mirrorMap,paving;
    uniform mat4 reflectionVP;
    uniform vec4 lampData[6];
    uniform float wetEnabled,sunUp,ripple,wave;
    ` +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      vec2 uv=street.xz;
      vec3 grain=texture2D(paving,uv*.181).rgb-.5;
      vec3 crack=texture2D(paving,uv*.039).rgb-.5;
      vec2 cell=fract(uv*2.)-.5;
      float ring=fract(wave*1.8+fract(sin(dot(floor(uv*2.),vec2(77.1,31.)))*561.));
      grain.rg+=.04*sin(uv*11.+wave)+ripple*cell*sin(52.*(length(cell)-ring))*(1.-ring);
      float seam=texture2D(paving,uv*.085).a;
      vec2 lane=abs(mod(uv+60.,120.)-60.);
      float tyre=abs(abs(mod(min(lane.x,lane.y),5.)-2.5)-.86);
      float tracks=(1.-smoothstep(.065,.23,tyre))*(.7+grain.b)*smoothstep(9.,17.,max(lane.x,lane.y));
      float wet=smoothstep(.018,.28,crack.b+grain.b*.37-grain.r*.07);
      roughnessFactor=clamp(.79-.51*wet+grain.r*.16-tracks*.052,.22,.96);
      diffuseColor.rgb*=(.75+grain.r*.44+grain.g*.24-.22*wet-.32*tracks)*(.17+.83*seam);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),wet*.67)+mat3(viewMatrix)*vec3(grain.r,0.,grain.g)*.058);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 eye=normalize(cameraPosition-street);
      float fres=pow(1.-max(eye.y,0.),3.);
      vec2 tile=abs(mod(uv+60.,120.)-60.);
      vec2 lamp=tile.x<tile.y?tile:tile.yx;
      float dist=length(vec2((lamp.x-8.4)*1.14,min(abs(lamp.y-28.),60.-lamp.y)*.62));
      float tunnel=step(abs(uv.x),11.)*step(abs(uv.y+60.),37.5);
      float farLamps=smoothstep(14.,27.,length(cameraPosition-street));
      vec3 pools=vec3(.049,.027,.012)*exp(-dist*.39)*farLamps*(1.-sunUp)*(1.-tunnel);
      // Indirect bounce under the active lamps, including power interruptions.
      for(int i=0;i<6;i++){
        vec2 dx=lampData[i].xz-uv;
        pools+=abs(lampData[i].w)*vec3(.012,.009,.006)*exp(-dot(dx,dx)*.034);
      }
      outgoingLight=outgoingLight*(1.-.68*tunnel)+pools*(.81+grain.g*.46);
      if(wetEnabled>.5){
        vec4 rc=reflectionVP*vec4(street,1.);
        vec2 at=rc.xy/rc.w*.5+.5;
        vec2 distortion=vec2(.009,.037)*roughnessFactor*(grain.rg+crack.rg*.96+crack.bb);
        at+=distortion;
        vec2 o=vec2(.002,.014)*roughnessFactor;
        vec3 image=texture2D(mirrorMap,at).rgb*.4;
        image+=(texture2D(mirrorMap,at+o).rgb+texture2D(mirrorMap,at-o).rgb)*.3;
        float fade=smoothstep(0.,.04,min(at.y,1.-at.y));
        outgoingLight=mix(outgoingLight,image,(.022+.295*fres)*(.055+.86*wet)*fade*(1.-smoothstep(22.,72.,length(cameraPosition-street))));
      }
      #include <opaque_fragment>`,
        );
  };
  return (t) => {
    uniforms.wave.value = t;
    uniforms.ripple.value = +s.rain;
    uniforms.wetEnabled.value = +s.planar;
    uniforms.sunUp.value = +s.day;
    if (!s.planar) return;
    mirror.position.copy(camera.position);
    mirror.position.y *= -1;
    camera.getWorldDirection(look);
    look.y *= -1;
    mirror.up.set(0, -1, 0);
    mirror.lookAt(look.add(mirror.position));
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    mirror.updateMatrixWorld();
    uniforms.reflectionVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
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
  `
uniform sampler2D colorTex,paving;
uniform mat4 projection;
uniform float showNormals;
varying vec2 vUv;
void main(){
 float d=texture2D(depths,vUv).x;
 vec3 p=viewAt(vUv,d);
 vec3 world=(cameraWorld*vec4(p,1.)).xyz;
 vec3 n=normalize(cross(dFdx(p),dFdy(p)));
 bool road=abs(world.y)<.008&&abs(world.x)<305.&&abs(world.z)<305.;
 vec3 tex=texture2D(paving,world.xz*.039).rgb-.5;
 vec3 grit=texture2D(paving,world.xz*.181).rgb-.5;
 float wet=smoothstep(.018,.28,tex.b+grit.b*.37-grit.r*.07);
 float rough=road?.79-.51*wet+grit.r*.16:1.;
 if(road)n=vec3(.032*tex.r,1.,.032*tex.g)*mat3(cameraWorld);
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
