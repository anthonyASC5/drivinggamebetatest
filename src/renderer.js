import { antialias, velocity } from './effects/antialias.js';
import { volumeShader } from './effects/volumetric.js';
import * as T from 'three';
import { probe, wetRoad, reflectShader } from './effects/reflections.js';
import { clouds, noiseVolume } from './effects/clouds.js';
import { reconstruction, atmosphere } from './effects/depth.js';
import { particles } from './effects/particles.js';

const compose =
  reconstruction +
  atmosphere +
  volumeShader +
  `
varying vec2 vUv;
uniform sampler2D colorTex,cloudTex,ssrTex;
uniform float useClouds,useSSR;
uniform vec2 cloudSize;
uniform int mode;
vec4 upsample(){
  // Bilateral 2x2 gather. Reject foreground taps at the skyline.
  vec2 sub=vUv*cloudSize-.5;
  vec4 sum=vec4(0.);float total=0.;
  for(int i=0;i<2;i++)for(int j=0;j<2;j++){
    vec2 offset=vec2(float(i),float(j));
    vec2 at=(floor(sub)+offset+.5)/cloudSize;
    vec2 wt=1.-abs(fract(sub)-offset);
    float w=wt.x*wt.y*step(1.,texture2D(depths,at).x);
    sum+=texture2D(cloudTex,at)*w;total+=w;
  }
  return sum/max(total,.0001);
}
void main(){
  vec2 uv=vUv;
  float d=texture2D(depths,uv).x;
  vec3 ray=direction(uv);
  vec4 reflected=vec4(0.);
  if(useSSR>.5||mode==2||mode==3)reflected=texture2D(ssrTex,uv);
  vec3 c;
  if(mode==1)c=vec3(1.-exp(-linearZ(d)*.012));
  else if(mode==2)c=reflected.rgb;
  else if(mode==3)c=vec3(reflected.a);
  else if(mode==4)c=vec3(upsample().a);
  else if(d>=1.){
    vec4 cloud=vec4(0.);
    if(useClouds>.5)cloud=upsample();
    c=mist(sky(ray)*(1.-cloud.a)+cloud.rgb+lightning*.28,ray,55.);
  }else{
    c=texture2D(colorTex,uv).rgb;
    c=mix(c,reflected.rgb,reflected.a*.18);
    vec3 pos=viewAt(uv,d);
    if(ao>.5)c*=occlusion(pos,uv);
    c=mist(air(c,pos,ray),ray,length(pos));
  }
  gl_FragColor=vec4(c,1.);
}`;
const blur = `
varying vec2 vUv;
uniform sampler2D image;
uniform vec2 stride;
uniform float threshold;
vec3 sampleLight(vec2 uv){
  vec3 c=texture2D(image,uv).rgb;
  float peak=max(c.r,max(c.g,c.b));
  return min(c,vec3(9.))*smoothstep(threshold-.38,threshold+.42,peak);
}
void main(){
  vec3 c=sampleLight(vUv)*.2;
  for(int i=1;i<=4;i++){
    vec2 offset=stride*float(i);
    c+=(sampleLight(vUv+offset)+sampleLight(vUv-offset))*(.16-.024*float(i));
  }
  gl_FragColor=vec4(c,1.);
}`;
const finish =
  reconstruction +
  velocity +
  `
uniform sampler2D composite,bloomTex;
uniform vec2 resolution;
uniform float cameraBlur;
uniform float vignette,fringe,bloomAmount,radial,grain,focus,clock,day;
uniform int mode;
varying vec2 vUv;
vec3 fetchColor(vec2 uv){return texture2D(composite,uv).rgb;}
void main(){
 vec2 p=vUv,v=p-.5;
 vec3 col=fetchColor(p);
 if(mode==0){
  if(focus>0.){
    float z=linearZ(texture2D(depths,p).r);
    float coc=smoothstep(.48,1.,abs(z-focus)/max(z,focus));
    for(int i=0;i<8;i++){
      float a=float(i)*2.4;
      col+=fetchColor(p+vec2(cos(a),sin(a))*coc*3./resolution);
    }
    col/=9.;
  }
  if(cameraBlur>.5){
   vec4 last=reproject(viewAt(p,texture2D(depths,p).x));
   vec2 delta=last.xy/max(last.w,.001)*.5+.5-p;
   if(length(delta)<.08){
    delta*=.085;
    col=col*.5+(fetchColor(p+delta)+fetchColor(p+delta*2.))*.25;
   }
  }
  if(radial>0.){
    vec2 shift=v*dot(v,v)*radial;
    for(int i=1;i<=6;i++)col+=fetchColor(p-shift*float(i));
    col/=7.;
  }
  if(bloomAmount>0.)col+=texture2D(bloomTex,p).rgb*bloomAmount;
  if(fringe>.5){vec2 offset=v*dot(v,v)*.004;col.rb=mix(col.rb,vec2(fetchColor(p+offset).r,fetchColor(p-offset).b),.38);}
  col*=vec3(1.)*(1.-vignette*.55*dot(v,v));
  col+=grain*.0014*(fract(52.982*fract(dot(gl_FragCoord.xy+clock,vec2(.06711,.00584))))-.5);
 }
 gl_FragColor=vec4(max(col,vec3(0.)),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

export function pipeline(canvas, scene, camera, world, car, s) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: false, powerPreference: 'high-performance' });
  // Three unrolls the point light loop. Skip the GGX evaluation altogether
  // for fragments outside a fixture radius, even on high clearcoat materials.
  const localLighting = T.ShaderChunk.lights_fragment_begin
    .replace(
      'getPointLightInfo( pointLight, geometryPosition, directLight );',
      `
      vec3 toLamp=pointLight.position-geometryPosition;
      if(pointLight.distance==0. || dot(toLamp,toLamp)<pointLight.distance*pointLight.distance){
      getPointLightInfo( pointLight, geometryPosition, directLight );`,
    )
    .replace('pointLight = pointLights[ i ];', '{ pointLight = pointLights[ i ];')
    .replace(
      'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
      '$& }}',
    );
  const optimize = (material) => {
    if (!material?.isMeshStandardMaterial || material.userData.localLighting) return;
    const compile = material.onBeforeCompile;
    const cacheKey = material.customProgramCacheKey();
    material.customProgramCacheKey = () => cacheKey + '-local';
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        localLighting,
      );
    };
    material.userData.localLighting = true;
  };
  scene.traverse((o) => optimize(o.material));
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.transmissionResolutionScale = 0.43;
  renderer.info.autoReset = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const hemi = new T.HemisphereLight(0xa0c6ff, 0x9c8481, 1);
  const sun = new T.DirectionalLight(0xffd5a1, 1.5);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { near: 1, far: 140, left: -29, right: 29, top: 29, bottom: -29 });
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.0003;
  scene.add(hemi, sun, sun.target);
  const targets = [];
  function target(depthBuffer = false) {
    const rt = new T.WebGLRenderTarget(1, 1, {
      type: hdr ? T.HalfFloatType : T.UnsignedByteType,
      depthBuffer,
    });
    targets.push(rt);
    return rt;
  }
  const opaque = target(true),
    mirror = target(true),
    sky = target(),
    ssr = target(),
    output = target(),
    glowX = target(),
    glowY = target();
  opaque.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
  const volume = noiseVolume();
  const params = {
    cameraBlur: 0,
    previousVP: new T.Matrix4(),
    carInverse: new T.Matrix4(),
    previousCar: new T.Matrix4(),
    ao: 1,
    volumeSteps: 6,
    pulse: 0,
    flashPower: 0,
    lightning: 0,
    lampData: world.lights.shafts,
    flashPoint: new T.Vector3(),
    beacon: world.beacon.position,
    carWorld: car.root.matrixWorld,
    fringe: 1,
    vignette: 1,
    invProj: camera.projectionMatrixInverse,
    cameraWorld: camera.matrixWorld,
    projection: camera.projectionMatrix,
    clipRange: new T.Vector2(camera.near, camera.far),
    resolution: new T.Vector2(),
    cloudSize: new T.Vector2(),
    depths: opaque.depthTexture,
    colorTex: opaque.texture,
    cloudTex: sky.texture,
    ssrTex: ssr.texture,
    composite: output.texture,
    bloomTex: glowY.texture,
    paving: world.noise,
    volume,
    lightDir: new T.Vector3(),
    absorption: new T.Color(),
    clock: 0,
    speed: 0,
    useClouds: 1,
    useSSR: 0,
    steps: 32,
    lights: 4,
    mode: 0,
    showNormals: 0,
    day: 0,
    base: 0,
    top: 0,
    wind: 0,
    coverage: 0,
    cloudDensity: 0,
    fogHeight: 0,
    bloomAmount: 0,
    radial: 0,
    grain: 1,
    focus: 0,
  };
  const uniforms = Object.fromEntries(Object.entries(params).map(([k, value]) => [k, { value }]));
  const quadScene = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const materials = [];
  function pass(code, extra = {}) {
    const material = new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { ...uniforms, ...extra },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: code,
    });
    materials.push(material);
    return material;
  }
  const cloudPass = pass(clouds),
    reflectionPass = pass(reflectShader),
    mixPass = pass(compose),
    finalPass = pass(finish);
  const blurX = pass(blur, {
    image: { value: output.texture },
    stride: { value: new T.Vector2() },
    threshold: { value: 1.14 },
  });
  const blurY = pass(blur, {
    image: { value: glowX.texture },
    stride: { value: new T.Vector2() },
    threshold: { value: -1 },
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mixPass);
  quad.frustumCulled = false;
  quadScene.add(quad);
  const fx = particles(uniforms, car, s, hdr);
  const planar = wetRoad(renderer, scene, camera, world, mirror, s);
  function draw(mat, rt) {
    quad.material = mat;
    renderer.setRenderTarget(rt);
    renderer.render(quadScene, cam);
  }
  const aa = antialias(camera, s, hdr, pass, target, draw, renderer);
  let lastScreen;
  const lastEye = new T.Vector3();
  const environments = [];
  if (!hdr)
    document.getElementById('warning').textContent =
      'RGBA8 fallback · environment probe off · 2,000 particle limit';
  function configure() {
    aa.reset();
    uniforms.cameraBlur.value = 0;
    const d = +s.day;
    if (s.environment && hdr) {
      try {
        environments[d] ??= probe(renderer, d);
        scene.environment = environments[d].texture;
      } catch (error) {
        console.warn('Environment unavailable', error);
        document.getElementById('warning').textContent = 'Environment probe unavailable';
        scene.environment = null;
      }
    } else scene.environment = null;
    scene.environmentIntensity = d ? 1.05 : 0.085;
    renderer.toneMappingExposure = d ? 0.93 : 0.81;
    scene.background = new T.Color(d ? 0x92bcf3 : 0x080a0f);
    hemi.intensity = (d ? 1.55 : 0) + (hdr ? 0 : 0.025);
    sun.color.set(d ? 0xffd5a1 : 0x97bcff);
    sun.intensity = d ? 3.2 : 0;
    sun.castShadow = !!d;
    world.halo.opacity = d ? 0.01 : 0.22;
    if (sun.shadow.mapSize.x !== s.shadows) {
      sun.shadow.mapSize.setScalar(s.shadows);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    const angle = (s.sun * Math.PI) / 180;
    params.lightDir.set(Math.sin(angle), d ? 0.72 : 0.19, -Math.cos(angle)).normalize();
    params.absorption
      .set(s.tint)
      .convertLinearToSRGB()
      .multiplyScalar(s.fog ? s.density * 1.86 : 0);
    for (const k of ['base', 'top', 'wind', 'coverage', 'cloudDensity']) uniforms[k].value = s[k];
    uniforms.day.value = d;
    uniforms.fogHeight.value = s.height;
    uniforms.steps.value = s.quality === 'High' ? 48 : 32;
    uniforms.lights.value = s.quality === 'High' ? 6 : 4;
    uniforms.mode.value = ['Beauty', 'Depth', 'Normals', 'SSR hits', 'Cloud density'].indexOf(s.debug);
    uniforms.showNormals.value = +(s.debug === 'Normals');
    uniforms.useClouds.value = +s.clouds;
    uniforms.useSSR.value = +s.ssr;
    uniforms.grain.value = +s.grain;
    uniforms.bloomAmount.value = s.bloom ? 0.105 : 0;
  }
  configure();
  function resize(w, h, dpr) {
    w = Math.max(2, Math.floor(w * dpr));
    h = Math.max(2, Math.floor(h * dpr));
    renderer.setSize(w, h, false);
    params.resolution.set(w, h);
    opaque.setSize(w, h);
    output.setSize(w, h);
    aa.resize(w, h);
    const size = (rt, divisor) => rt.setSize(Math.ceil(w / divisor), Math.ceil(h / divisor));
    const divisor = { Full: 1, Half: 2, Quarter: 4 }[s.mirrorQuality];
    size(ssr, divisor);
    size(mirror, divisor);
    size(sky, s.skyQuality === 'Half' || (s.skyQuality === 'Preset' && s.quality === 'High') ? 2 : 4);
    params.cloudSize.set(sky.width, sky.height);
    size(glowX, 4);
    size(glowY, 4);
    blurX.uniforms.stride.value.set(1 / glowX.width, 0);
    blurY.uniforms.stride.value.set(0, 1 / glowY.height);
  }
  let direct = false;
  function fallback(reason) {
    if (direct) return;
    direct = true;
    console.warn('Direct rendering fallback', reason);
    document.getElementById('warning').textContent =
      'Direct lighting fallback · reload to retry graphics effects';
    renderer.clippingPlanes = [];
    renderer.shadowMap.autoUpdate = true;
    world.road.visible = true;
    world.road.material.onBeforeCompile = () => {};
    world.road.material.needsUpdate = true;
    scene.fog = new T.FogExp2(0x7288ab, 0.004);
  }
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    fallback(gl.getShaderInfoLog(vs) + gl.getShaderInfoLog(fs) + gl.getProgramInfoLog(program));
  };
  function render(t) {
    if (!direct) {
      try {
        const screen = document.body.dataset.screen || '';
        if (screen !== lastScreen) {
          lastScreen = screen;
          aa.reset();
          uniforms.cameraBlur.value = 0;
        }
        aa.begin();
        renderPasses(t);
      } catch (error) {
        fallback(error);
      } finally {
        aa.end();
      }
      if (!direct) return;
    }
    renderer.info.reset();
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }
  function renderPasses(t) {
    if (camera.position.distanceToSquared(lastEye) > 25) {
      aa.reset();
      uniforms.cameraBlur.value = 0;
    }
    lastEye.copy(camera.position);
    renderer.info.reset();
    const speed = Math.abs(car.state.speed);
    uniforms.speed.value = speed;
    uniforms.clock.value = t;
    uniforms.focus.value = s.dof ? camera.position.distanceTo(scene.userData.target || car.pos) : 0;
    uniforms.radial.value = s.blur ? Math.max(0, speed - 16) * 0.00065 : 0;
    sun.target.position.copy(scene.userData.target || car.pos);
    sun.position.copy(sun.target.position).addScaledVector(params.lightDir, 63);
    renderer.shadowMap.autoUpdate = true;
    const pulse = Math.pow(Math.max(0, Math.sin(t * 8)), 3);
    const strike = s.storm && t % 19 > 12.7 && t % 19 < 13.15 ? Math.max(0, Math.sin(48 * t)) : 0;
    world.beacon.intensity = pulse * 8;
    world.lights.update(scene.userData.target || car.pos, t, s.day);
    world.green.color.g = t % 7 < 0.9 ? 0.15 : 1.55;
    hemi.intensity = s.day ? 1.55 : strike * 0.32;
    uniforms.lightning.value = strike;
    uniforms.pulse.value = pulse;
    uniforms.flashPower.value = scene.userData.flash.intensity / 13;
    params.flashPoint.copy(scene.userData.flash.position);
    for (const k of ['ao', 'fringe', 'vignette', 'volumeSteps']) uniforms[k].value = +s[k];
    car.glassQuality(s.quality === 'High' && hdr);
    world.wind(t);
    world.architectureLOD(camera);
    planar(t);
    renderer.shadowMap.autoUpdate = !s.planar;
    renderer.setRenderTarget(opaque);
    renderer.render(scene, camera);
    const mode = uniforms.mode.value;
    if (s.clouds || mode === 4) draw(cloudPass, sky);
    if (s.ssr || mode === 2 || mode === 3) draw(reflectionPass, ssr);
    draw(mixPass, output);
    if (mode === 0) {
      fx.draw(renderer, camera);
      if (s.bloom) {
        draw(blurX, glowX);
        draw(blurY, glowY);
      }
    }
    params.carInverse.copy(car.root.matrixWorld).invert();
    uniforms.composite.value = aa.apply(output);
    draw(finalPass, null);
    params.previousCar.copy(car.root.matrixWorld);
    params.previousVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    uniforms.cameraBlur.value = +s.motion;
  }
  function dispose() {
    aa.dispose();
    fx.dispose();
    volume.dispose();
    sun.shadow.dispose();
    for (const obj of [...targets, ...materials, ...environments, quad.geometry, renderer]) obj?.dispose();
  }
  return { renderer, render, resize, configure, dispose, hdr };
}
