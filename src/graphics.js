import { antialias, velocity } from './effects/antialias.js';
import { volumeShader } from './effects/volumetric.js';
import * as T from 'three';
import { micro, microShader } from './effects/Micro.js';
import { roadUniforms } from './effects/Road.js';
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
  // One bad pixel would spread through the history buffer; drop it here.
  if(!(dot(c,c)<1e7))c=vec3(0.);
  gl_FragColor=vec4(min(c,vec3(240.)),1.);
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
uniform vec4 wells[3];
uniform int mode;
varying vec2 vUv;
vec3 fetchColor(vec2 uv){return texture2D(composite,uv).rgb;}
void main(){
 vec2 p=vUv,v=p-.5;
 float hollow=0.;
 // Heavy things bend the picture: light is dragged round the middle of each well.
 for(int i=0;i<3;i++){
  vec4 w=wells[i];
  if(w.w<=0.)continue;
  vec2 d=vUv-w.xy;d.x*=resolution.x/resolution.y;
  float r=length(d)/w.z;
  if(r>=1.)continue;
  float k=w.w*pow(1.-r,2.),turn=k*1.7;
  vec2 bent=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*d*(1.-k*.75+.05*sin(r*26.-clock*9.)*(1.-r));
  bent.x*=resolution.y/resolution.x;
  p+=w.xy+bent-vUv;
  hollow+=w.w*smoothstep(.2,.02,abs(r-.42))*.5;
 }
 vec3 col=fetchColor(p);
 col+=vec3(.1,.03,.26)*hollow;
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
  if(cameraBlur>0.){
   vec4 last=reproject(viewAt(p,texture2D(depths,p).x));
   vec2 delta=last.xy/max(last.w,.001)*.5+.5-p;
   // Fades out where a neighbour would be too far away to be the same thing.
   float moved=1.-smoothstep(.03,.08,length(delta));
   if(moved>0.){
    delta*=.085*cameraBlur;
    col=mix(col,col*.5+(fetchColor(p+delta)+fetchColor(p+delta*2.))*.25,moved);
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
 }
 gl_FragColor=vec4(max(col,vec3(0.)),1.);
}`;
// Contrast adaptive sharpening on display-referred colour. The weight comes from
// the headroom left in each 3x3 neighbourhood, so flat noise and edges that are
// already hard are left alone, and the result never leaves the local range by
// more than a sliver, which is what keeps halos out.
const sharpen = `
uniform sampler2D graded;
uniform vec2 resolution;
uniform float cas,grain,clock;
uniform int mode;
varying vec2 vUv;
vec3 tap(float x,float y){return sqrt(clamp(toneMapping(texture2D(graded,vUv+vec2(x,y)/resolution).rgb),0.,1.));}
void main(){
 vec3 e=tap(0.,0.),c=e;
 if(mode==0&&cas>0.){
  vec3 b=tap(0.,-1.),d=tap(-1.,0.),f=tap(1.,0.),h=tap(0.,1.);
  vec3 a=tap(-1.,-1.),g=tap(1.,-1.),i=tap(-1.,1.),j=tap(1.,1.);
  vec3 lo=min(min(min(b,d),min(f,h)),e),hi=max(max(max(b,d),max(f,h)),e);
  vec3 lo2=min(lo,min(min(a,g),min(i,j))),hi2=max(hi,max(max(a,g),max(i,j)));
  vec3 low=lo+lo2,high=hi+hi2;
  vec3 room=sqrt(clamp(min(low,2.-high)/max(high,vec3(.001)),0.,1.));
  // Contrast below the grain floor is noise rather than texture.
  float detail=smoothstep(.006,.03,dot(hi-lo,vec3(.299,.587,.114)));
  vec3 w=-room*mix(.08,.2,cas)*detail*min(1.,cas*2.);
  c=(e+(b+d+f+h)*w)/(1.+4.*w);
  vec3 slack=(hi-lo)*.12;
  c=clamp(c,lo-slack,hi+slack);
 }
 c*=c;
 if(mode==0)c+=grain*.0014*(fract(52.982*fract(dot(gl_FragCoord.xy+clock,vec2(.06711,.00584))))-.5);
 gl_FragColor=vec4(max(c,vec3(0.)),1.);
 #include <colorspace_fragment>
}`;

// The scene and world are whichever stage is showing: the city, the highway or
// its garage. `stage` swaps them; everything below reads the current pair.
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
  const optimize = (material, object) => {
    if (!material?.isMeshStandardMaterial || material.userData.localLighting) return;
    const detailed = material !== world.road.material && micro(material, object);
    const compile = material.onBeforeCompile;
    const cacheKey = material.customProgramCacheKey();
    material.customProgramCacheKey = () => cacheKey + (detailed ? '-micro' : '-local');
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        localLighting,
      );
      if (detailed) microShader(this, shader);
    };
    material.userData.localLighting = true;
  };
  // Road, paving and facades are mostly seen edge-on, so every mipmapped
  // texture gets as many anisotropic taps as the driver and the setting allow.
  const most = renderer.capabilities.getMaxAnisotropy(), filtered = new Set();
  function tune() {
    scene.traverse((o) => {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m) continue;
        optimize(m, o);
        for (const k in m) if (m[k]?.isTexture && m[k].generateMipmaps !== undefined && !m[k].isRenderTargetTexture) filtered.add(m[k]);
      }
    });
    filter();
  }
  function filter() {
    const taps = Math.max(1, Math.min(most, s.filtering));
    for (const t of [world.noise, ...filtered]) {
      if (t.anisotropy === taps || (t.minFilter !== T.LinearMipmapLinearFilter && !t.mipmaps?.length)) continue;
      t.anisotropy = taps;
      // Sampler state is only applied with an upload; images already on the GPU keep theirs until then.
      if (renderer.properties.has(t)) apply(t, taps);
    }
  }
  function apply(t, taps) {
    const gl = renderer.getContext(), ext = renderer.extensions.get('EXT_texture_filter_anisotropic'), handle = renderer.properties.get(t).__webglTexture;
    if (!ext || !handle) return;
    renderer.state.bindTexture(gl.TEXTURE_2D, handle);
    gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, taps);
  }
  scene.userData.tune = tune;
  const bent = new T.Vector3();
  tune();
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
    graded = target(),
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
    wells: [0, 1, 2].map(() => new T.Vector4()),
    // How far the floating origin has moved, and how low the sun sits.
    drift: new T.Vector3(),
    dusk: 0,
    graded: graded.texture,
    cas: 0,
  };
  const roadMaps = roadUniforms(),
    uniforms = { ...Object.fromEntries(Object.entries(params).map(([k, value]) => [k, { value }])), ...roadMaps };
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
    finalPass = pass(finish),
    sharpenPass = pass(sharpen);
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
  const cityReflection = wetRoad(renderer, scene, camera, world, mirror, s, roadMaps);
  function draw(mat, rt) {
    quad.material = mat;
    renderer.setRenderTarget(rt);
    renderer.render(quadScene, cam);
  }
  const aa = antialias(camera, s, hdr, pass, target, draw, renderer);
  let lastScreen;
  const lastEye = new T.Vector3();
  const haze = new T.Color(),
    environments = [],
    moonFrom = new T.Vector3(34, 46, 26);
  if (!hdr)
    document.getElementById('warning').textContent =
      'RGBA8 fallback · environment probe off · 2,000 particle limit';
  function configure(key) {
    if (key === 'filtering') filter();
    aa.reset();
    uniforms.cameraBlur.value = 0;
    if (s.environment && hdr) {
      try {
        // Both skies are ready up front, so dawn never stops to build one.
        for (const d of [0, 1]) environments[d] ??= probe(renderer, d);
        scene.environment = environments[0].texture;
      } catch (error) {
        console.warn('Environment unavailable', error);
        document.getElementById('warning').textContent = 'Environment probe unavailable';
        scene.environment = null;
      }
    } else scene.environment = null;
    scene.background ??= new T.Color();
    // Always a shadow caster: switching that would rebuild every shader. At
    // night the map simply stops updating and counts for nothing.
    sun.castShadow = true;
    if (sun.shadow.mapSize.x !== s.shadows) {
      sun.shadow.mapSize.setScalar(s.shadows);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    params.absorption
      .set(s.tint)
      .convertLinearToSRGB()
      .multiplyScalar(s.fog ? s.density * 1.86 : 0);
    for (const k of ['base', 'top', 'wind', 'coverage', 'cloudDensity']) uniforms[k].value = s[k];
    haze.copy(params.absorption);
    uniforms.fogHeight.value = s.height;
    uniforms.steps.value = s.quality === 'High' ? 48 : 32;
    uniforms.lights.value = s.quality === 'High' ? 6 : 4;
    uniforms.mode.value = ['Beauty', 'Depth', 'Normals', 'SSR hits', 'Cloud density'].indexOf(s.debug);
    uniforms.showNormals.value = +(s.debug === 'Normals');
    uniforms.useClouds.value = +s.clouds;
    uniforms.useSSR.value = +s.ssr;
    uniforms.grain.value = +s.grain;
    uniforms.cas.value = s.sharpen;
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
    graded.setSize(w, h);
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
  // Everything that dawn and dusk change, blended by how much daylight there is.
  const nightSky = new T.Color(0x080a0f), daySky = new T.Color(0x92bcf3), moonlight = new T.Color(0x97bcff), sunlight = new T.Color(0xffd5a1), low = new T.Color(0xff8a4a);
  function sky_(k) {
    const { lerp, smoothstep } = T.MathUtils, up = smoothstep(k, 0.1, 1), angle = ((s.sun + 26 * (1 - k)) * Math.PI) / 180;
    // A stage with its own weather says how low the sun is and where it stands.
    const sky = scene.userData.sky, dusk = sky?.dusk ?? 0;
    params.lightDir.set(Math.sin(angle), lerp(0.19, 0.72, k) * (1 - 0.72 * dusk), -Math.cos(angle)).normalize();
    uniforms.dusk.value = dusk * k;
    uniforms.day.value = k;
    renderer.toneMappingExposure = lerp(0.81, 0.93, k) * (sky?.exposure ?? 1);
    scene.background.lerpColors(nightSky, daySky, k);
    sun.color.copy(moonlight);
    if (k > 0.1) sun.color.lerpColors(low, sunlight, up);
    sun.intensity = 3 * Math.max(up, dusk * 0.62 * smoothstep(k, 0.05, 0.3)) * (sky?.sun ?? 1);
    sun.shadow.autoUpdate = k > 0.1;
    sun.shadow.intensity = k > 0.1 ? 1 : 0;
    world.halo.opacity = lerp(0.22, 0.01, k);
    if (scene.environment && environments[1]) scene.environment = environments[+(k > 0.1)].texture;
    scene.environmentIntensity = k > 0.1 ? lerp(0.085, 0.42, (k - 0.1) / 0.9) : 0.085;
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
    const day = scene.userData.daylight ?? 0;
    sky_(day);
    uniforms.focus.value = s.dof ? camera.position.distanceTo(scene.userData.target || car.pos) : 0;
    const weather = scene.userData.sky;
    uniforms.radial.value = weather ? weather.radial : s.blur ? Math.max(0, speed - 16) * 0.00065 : 0;
    if (weather) {
      params.absorption.copy(haze).multiplyScalar(weather.clearness).add(weather.fog);
      uniforms.coverage.value = weather.coverage;
      uniforms.cloudDensity.value = weather.cloudDensity;
    }
    sun.target.position.copy(scene.userData.target || car.pos);
    sun.position.copy(sun.target.position).addScaledVector(params.lightDir, 63);
    renderer.shadowMap.autoUpdate = true;
    const pulse = Math.pow(Math.max(0, Math.sin(t * 8)), 3);
    const strike = weather ? weather.strike : s.storm && t % 19 > 12.7 && t % 19 < 13.15 ? Math.max(0, Math.sin(48 * t)) : 0;
    world.beacon.intensity = pulse * 8;
    world.lights.update(scene.userData.target || car.pos, t, day, scene.userData.indoors);
    if (world.green) world.green.color.g = t % 7 < 0.9 ? 0.15 : 1.55;
    // Lamps indoors bounce off papered walls, which a warm fill stands in for.
    const within = !!scene.userData.indoors;
    const [above, below, fill] = scene.userData.tone ?? [0xffd9b0, 0x8a6248, 0.34];
    hemi.intensity = within ? fill : 1.05 * day + (weather?.glow ?? 0) + strike * 0.32 * (1 - day) + (hdr ? 0 : 0.025);
    hemi.color.set(within ? above : weather?.above ?? 0xa0c6ff);
    hemi.groundColor.set(within ? below : weather?.below ?? 0x9c8481);
    uniforms.lightning.value = strike;
    // Gravity wells asked for since the last frame, as screen position and size.
    const warps = scene.userData.warps ? [...scene.userData.warps.values()] : [];
    params.wells.forEach((o, i) => {
      const a = warps[i];
      if (!a) return void (o.w = 0);
      bent.copy(a.at).applyMatrix4(camera.matrixWorldInverse);
      const depth = -bent.z;
      bent.applyMatrix4(camera.projectionMatrix);
      o.set(bent.x * 0.5 + 0.5, bent.y * 0.5 + 0.5, (a.size / Math.max(0.3, depth)) * camera.projectionMatrix.elements[5] * 0.5, depth > 0.1 ? a.strength : 0);
    });
    scene.userData.warps?.clear();
    uniforms.pulse.value = pulse;
    uniforms.flashPower.value = scene.userData.flash.intensity / 13;
    params.flashPoint.copy(scene.userData.flash.position);
    for (const k of ['ao', 'fringe', 'vignette', 'volumeSteps']) uniforms[k].value = +s[k];
    car.glassQuality(s.quality === 'High' && hdr);
    world.wind(t);
    world.park?.update(t, camera);
    // Moonlight breaks through over the park. Only its strength changes, so
    // crossing the kerb never recompiles a material.
    if (day <= 0.1 && !world.park) sun.intensity = (weather?.moon ?? 0) + strike * 2;
    else if (day <= 0.1) {
      const { park } = world,
        out = Math.max(Math.abs(camera.position.x - park.x), Math.abs(camera.position.z - park.z)) - park.half,
        moon = 1 - T.MathUtils.smoothstep(out, 4, 62);
      sun.intensity = moon * (0.62 + strike * 2);
      sun.position.copy(sun.target.position).add(moonFrom);
      scene.environmentIntensity = 0.085 + 0.1 * moon;
    }
    world.architectureLOD(camera);
    if (within) {
      sun.intensity = 0;
      scene.environmentIntensity = 0.2;
    }
    else (world.reflect ?? cityReflection)(t, mirror);
    renderer.shadowMap.autoUpdate = !s.planar;
    renderer.setRenderTarget(opaque);
    renderer.render(scene, camera);
    const mode = uniforms.mode.value;
    if (s.clouds || mode === 4) draw(cloudPass, sky);
    // The screen-space pass finds the road by its height, which only works on flat streets.
    const traced = s.ssr && !world.reflect;
    uniforms.useSSR.value = +traced;
    if (traced || mode === 2 || mode === 3) draw(reflectionPass, ssr);
    draw(mixPass, output);
    if (mode === 0) {
      fx.draw(renderer, camera, weather);
      world.fx?.draw(renderer, camera);
      if (s.bloom) {
        draw(blurX, glowX);
        draw(blurY, glowY);
      }
    }
    params.carInverse.copy(car.root.matrixWorld).invert();
    uniforms.composite.value = aa.apply(output);
    draw(finalPass, graded);
    draw(sharpenPass, null);
    params.previousCar.copy(car.root.matrixWorld);
    params.previousVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    uniforms.cameraBlur.value = weather ? weather.motion : +s.motion;
  }
  // Start every program this scene needs, then wait without holding the page up.
  async function precompile() {
    renderer.setRenderTarget(opaque);
    renderer.compile(scene, camera);
    renderer.setRenderTarget(null);
    const pending = new Set(renderer.info.programs);
    while (pending.size) {
      for (const p of pending) if (p.isReady()) pending.delete(p);
      if (pending.size) await new Promise((r) => setTimeout(r, 12));
    }
  }
  // Bring another scene on. Lights that belong to the pipeline go with it.
  function stage(next) {
    ({ scene, world } = next);
    scene.background ??= new T.Color();
    scene.environment = s.environment && environments[0] ? environments[0].texture : null;
    scene.userData.tune = tune;
    scene.add(hemi, sun, sun.target, car.root);
    uniforms.lampData.value = world.lights.shafts;
    uniforms.beacon.value = world.beacon.position;
    [camera.near, camera.far] = next.clip ?? [0.11, 920];
    uniforms.clipRange.value.set(camera.near, camera.far);
    camera.updateProjectionMatrix();
    uniforms.drift.value.set(0, 0, 0);
    if (!next.keep) sun.shadow.needsUpdate = true;
    tune();
    configure();
  }
  // The floating origin moved: carry the history buffers' idea of the world along.
  const slide = new T.Matrix4();
  function rebase(x, z) {
    lastEye.x -= x;
    lastEye.z -= z;
    params.previousVP.multiply(slide.makeTranslation(x, 0, z));
    params.previousCar.premultiply(slide.makeTranslation(-x, 0, -z));
    uniforms.drift.value.x += x;
    uniforms.drift.value.z += z;
    car.root.updateMatrixWorld(true);
  }
  // Hand a stage's buffers back to the driver. The arrays stay in memory, so
  // whatever is drawn again later simply uploads again.
  function release(root) {
    const freed = new Set();
    root.traverse((o) => {
      if (o.isInstancedMesh) freed.add(o);
      if (o.geometry) freed.add(o.geometry);
      for (const m of [o.material].flat()) if (m) for (const k in m) if (m[k]?.isTexture && !m[k].isRenderTargetTexture) freed.add(m[k]);
    });
    for (const o of freed) o.dispose();
  }
  function dispose() {
    aa.dispose();
    fx.dispose();
    volume.dispose();
    sun.shadow.dispose();
    for (const obj of [...targets, ...materials, ...environments, quad.geometry, renderer]) obj?.dispose();
  }
  return { renderer, render, resize, configure, dispose, hdr, tune, precompile, stage, rebase, release, mirror, uniforms };
}


// Pool actual light sources near the player. Distant lamp pools are baked
// analytically into the pavement. Faulty bulbs also modulate the fog pass.
export function streetLights(scene, lit) {
  const lamps = [],
    power = [];
  const bulbs = [lit(4.9, 2.81, 1.35), lit(3.1, 3.23, 3.4), lit(4.9, 2.81, 1.35), lit(3.1, 3.23, 3.4)];
  const pool = Array.from({ length: 6 }, () => {
    const l = new T.PointLight(0xffc88a, 0, 22, 2);
    scene.add(l);
    return l;
  });
  const shafts = pool.map(() => new T.Vector4());
  function register(x, y, z) {
    const i = lamps.length;
    const kind = (i % 7 === 1 || i % 11 === 4 || (z === 92 && x === 8.4) ? 2 : 0) + (i % 3 === 0 ? 1 : 0);
    lamps.push({ p: new T.Vector3(x, y - 0.17, z), kind });
    return bulbs[kind];
  }
  function fixture(light) {
    lamps.push({ p: light.position, light, kind: 0 });
  }
  function update(target, t, day, within) {
    power[0] = power[1] = 1;
    power[2] = t % 5.9 < 0.61 ? 0.08 + 0.92 * Math.pow(Math.sin(t * 45 + 1.1), 4) : 1;
    power[3] = (t + 2.7) % 7.8 < 0.81 ? 0.04 + 0.96 * Math.pow(Math.cos(t * 32), 2) : 1;
    bulbs[2].color.copy(bulbs[0].color).multiplyScalar(power[2]);
    bulbs[3].color.copy(bulbs[1].color).multiplyScalar(power[3]);
    for (const lamp of lamps) {
      lamp.range = lamp.off ? Infinity : lamp.p.distanceToSquared(target);
      // A nearby street remains illuminated when another fixture is just
      // behind the wall. Give short-range sources a smaller region of influence.
      if (lamp.light) lamp.range *= 1.45;
      // Interiors have the whole pool to themselves, and streets never see it.
      if (!!lamp.light?.userData.indoor !== !!within || lamp.light?.userData.off) lamp.range = Infinity;
    }
    lamps.sort((a, b) => a.range - b.range);
    const limit = lamps[pool.length]?.range ?? Infinity;
    for (let i = 0; i < pool.length; i++) {
      const { p, kind, range, light } = lamps[i],
        l = pool[i];
      if (range === Infinity) {
        l.intensity = 0;
        shafts[i].set(p.x, p.y, p.z, 0);
        continue;
      }
      const fade = limit === Infinity ? 1 : T.MathUtils.smoothstep(limit - range, 0, within ? 9 : 95);
      // Street lamps fade out with the dawn and come back at dusk.
      const need = within ? 1 : 1 - 0.96 * day, amount = (lamps[i].off ? 0 : power[kind]) * fade * need;
      l.position.copy(p);
      if (light) {
        l.color.copy(light.color);
        l.distance = light.distance;
        l.intensity = light.intensity * fade * need;
        shafts[i].set(p.x, p.y, p.z, (light.intensity * fade * need) / 175);
        continue;
      }
      l.distance = 23;
      l.color.set(kind % 2 ? 0xedefff : 0xffc483);
      l.intensity = (p.y > 7 ? 98 : 32) * amount;
      shafts[i].set(p.x, p.y, p.z, amount * (kind % 2 ? -1 : 1));
    }
  }
  return { get last() { return lamps.at(-1); }, register, update, shafts, fixture };
}

export function playerLighting(scene, camera, car) {
  const keyLight = new T.PointLight(0xffb181, 0, 5);
  const flashlight = new T.SpotLight(0xfff0d5, 0, 23, 0.54, 0.64, 2);
  scene.add(keyLight, flashlight, flashlight.target);
  // Death and the boss introduction place their own light for the frame.
  const staged = { at: new T.Vector3(), color: 0, power: 0, range: 8 };
  function stage(at, color, power, range) {
    staged.at.copy(at);
    Object.assign(staged, { color, power, range });
  }
  function update(mode, opening, inShop, inHotel, p, isOnFoot) {
    car.furnish(camera, document.body.dataset.screen === 'garage' ? 1 : scene.userData.daylight ?? 0);
    if (mode === 'DEAD' || mode === 'BOSS_INTRO' || mode === 'SCENE' || mode === 'CUTSCENE') {
      flashlight.intensity = 0;
      keyLight.position.copy(staged.at);
      keyLight.color.set(staged.color);
      keyLight.intensity = staged.power;
      keyLight.distance = staged.range;
      return;
    }
    const bay = document.body.dataset.screen === 'garage';
    const cockpit = mode === 'DRIVING' && car.state.cameraView === 3 && !bay;
    const waking = mode === 'AWAKENING';
    const attack = waking && opening.attacking;
    keyLight.intensity = attack ? 7 : bay ? 33 : cockpit ? 0.8 : 0;
    if (waking) opening.light(keyLight, flashlight);
    keyLight.color.set(bay ? 0xe2eeff : 0xffd2a0);
    keyLight.distance = bay ? 9 : 4;
    if (cockpit) keyLight.position.copy(camera.position);
    if (bay) {
      keyLight.position.lerpVectors(car.pos, camera.position, 0.56);
      keyLight.position.y += 1.05;
    }
    const indoors = inShop || (p.x < -16 && p.x > -41 && Math.abs(p.z - 88) < 12) || inHotel;
    const hall = inHotel;
    flashlight.intensity = isOnFoot ? (hall ? (hall === true ? 15 : hall) : inShop ? 0 : indoors ? 8 : 58) : attack ? 46 : 0;
    flashlight.angle = attack ? 0.26 : indoors && !hall ? 0.335 : 0.54;
    if (isOnFoot) {
      flashlight.position.copy(p);
      flashlight.position.y += 1.52;
      flashlight.target.position.set(0, 0, -9).applyQuaternion(camera.quaternion).add(camera.position);
    }
  }
  return { flashlight, update, stage };
}

export const lightingFixtures = {
  headlamp: () => new T.SpotLight(0xfff3da, 141, 38, 0.5, 0.6, 1.4),
  brakeLamp: () => new T.PointLight(0xff1004, 1.1, 4, 1.6),
  workLamp: () => new T.PointLight(0xdeeeff, 95, 16, 1.65),
  garageFill: () => new T.PointLight(0xd9edff, 73, 13, 2),
  beacon: () => new T.PointLight(0xff1909, 9, 14),
  alleyLantern: () => new T.PointLight(0xffdaa3, 9, 5, 1.8),
  storefront: () => new T.PointLight(0xffcf96, 36, 8, 1.8),
  dealer: () => new T.PointLight(0xffce91, 32, 10),
  lot: () => new T.PointLight(0xffdca8, 420, 34, 1.7),
  parkLamp: () => new T.PointLight(0xffc27a, 74, 21, 1.6),
  nest: () => new T.PointLight(0xffb066, 11, 9, 1.8),
  fire: () => new T.PointLight(0xff7a26, 0, 17, 1.8),
  flash: () => new T.PointLight(0xffb35a, 0, 8),
  fixture: (color, power, range) => new T.PointLight(color, power, range, 2),
};
