import * as T from 'three';
import { scanned } from './Textures.js';

// Tileable multiscale weathering. One packed texture carries AO, roughness
// and metallic masks in the channels used by MeshStandardMaterial.
export function surfaces() {
  let seed = 30991;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const n = 1024,
    len = n * n;
  function field(w, h) {
    const grid = Float32Array.from({ length: w * h }, random);
    const f = new Float32Array(len);
    for (let j = 0; j < n; j++) {
      const a = (j * h) / n,
        y = Math.floor(a),
        t = a - y,
        k = y * w,
        l = ((y + 1) % h) * w;
      for (let i = 0; i < n; i++) {
        const u = (i * w) / n,
          x = Math.floor(u),
          b = (x + 1) % w,
          r = u - x;
        f[j * n + i] =
          (grid[k + x] * (1 - r) + grid[k + b] * r) * (1 - t) + (grid[l + x] * (1 - r) + grid[l + b] * r) * t;
      }
    }
    return f;
  }
  const clouds = field(8, 8),
    patches = field(47, 47),
    streak = field(160, 5),
    chips = field(280, 280);
  function texture(data, color = false) {
    const tex = new T.DataTexture(new Uint8Array(data.buffer), n, n);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 8;
    if (color) tex.colorSpace = T.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
  function generate(metal) {
    const heights = new Float32Array(len);
    const base = new Uint8ClampedArray(len * 4),
      orm = new Uint8ClampedArray(len * 4),
      normal = new Uint8ClampedArray(len * 4);
    for (let i = 0; i < len; i++) {
      const coarse = clouds[i] * 0.42 + patches[i] * 0.18 + streak[i] * 0.27 + chips[i] * 0.13;
      const grit = random(),
        stain = Math.max(0, 0.49 - coarse) * 2.6;
      const pit = grit < 0.026 || chips[i] < 0.07;
      const light = 200 + grit * 37 + (coarse - 0.5) * 56 - stain * 124 - (pit ? 84 : 0);
      const j = i * 4;
      base[j] = light;
      base[j + 1] = light - stain * 15;
      base[j + 2] = light - stain * 30;
      base[j + 3] = 255;
      orm[j] = pit ? 79 : 246 - stain * 58;
      orm[j + 1] = (metal ? 135 : 192) + grit * 47 + stain * 105;
      orm[j + 2] = metal ? 250 - stain * 181 : 0;
      orm[j + 3] = 255;
      heights[i] = grit * 0.15 + chips[i] * 0.36 + coarse * 0.44 - (pit ? 0.32 : 0);
    }
    for (let i = 0; i < (metal ? 620 : 120); i++) {
      let x = random() * n,
        y = random() * n;
      const dx = random() - 0.5,
        dy = random() - 0.5;
      for (let j = 0; j < 80; j++) {
        const index = (Math.floor(x + n) % n) + (Math.floor(y + n) % n) * n;
        heights[index] -= 0.23;
        orm[index * 4 + 1] = 245;
        orm[index * 4 + 2] = 12;
        for (let k = 0; k < 3; k++) base[index * 4 + k] *= metal ? 0.65 : 0.81;
        x += dx + (random() - 0.5) * 0.48;
        y += dy + (random() - 0.5) * 0.48;
      }
    }
    for (let i = 0; i < len; i++) {
      const x = i % n,
        j = i * 4;
      normal[j] = 128 + 158 * (heights[x ? i - 1 : i + n - 1] - heights[x === n - 1 ? i - n + 1 : i + 1]);
      normal[j + 1] = 128 + 158 * (heights[(i + len - n) % len] - heights[(i + n) % len]);
      normal[j + 2] = 245;
      normal[j + 3] = 255;
    }
    return { map: texture(base, true), normalMap: texture(normal), packed: texture(orm) };
  }
  // Walls and slabs are photographed concrete; the tint cancels the scan's own
  // colour so the palette of the city still decides.
  const scan = (key, mean) => {
    const { map, normalMap, roughnessMap } = scanned(key);
    return map && { map, normalMap, packed: roughnessMap, tint: new T.Color(...mean.map((v) => 0.5 / v)), relief: 1.1, scan: true };
  };
  const stone = scan('concrete', [0.107, 0.081, 0.058]) ?? generate(false),
    paving = scan('paving', [0.218, 0.179, 0.135]) ?? stone,
    metal = generate(true);
  function finish(color, { pavement, ...options } = {}) {
    const maps = options.metalness ? metal : pavement ? paving : stone;
    const mat = new T.MeshStandardMaterial({
      color,
      map: maps.map,
      normalMap: maps.normalMap,
      normalScale: new T.Vector2(0.54, 0.54),
      roughnessMap: maps.packed,
      metalnessMap: maps.packed,
      aoMap: maps.packed,
      ...options,
    });
    mat.customProgramCacheKey = () => 'finish' + (pavement ? 1 : 0);
    // Scans keep height where metalness would be.
    if (maps.scan) mat.metalnessMap = null;
    if (maps.tint && mat.map === maps.map) mat.color.multiply(maps.tint);
    if (maps.relief) mat.normalScale.setScalar(maps.relief);
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      #ifdef USE_INSTANCING
        vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vec2 tile=uv*vec2(abs(normal.x)>.65?size.z:size.x,abs(normal.y)>.65?size.z:size.y)*${pavement ? '.555' : '.42'}+instanceMatrix[3].xz*.31;
        vMapUv=tile;vNormalMapUv=tile;vRoughnessMapUv=tile;vAoMapUv=tile;
        #ifdef USE_METALNESSMAP
        vMetalnessMapUv=tile;
        #endif
      #endif`,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        vec3 world=cameraPosition-vViewPosition*mat3(viewMatrix);
        float height=world.y;
        // Low-frequency lamp bounce along the neighbouring facade, baked
        // analytically using the same street spacing as the light fixtures.
        vec2 tile=abs(mod(world.xz+60.,120.)-60.);
        vec2 line=tile.x<tile.y?tile:tile.yx;
        vec3 toLamp=vec3(line.x-8.4,height-8.7,min(abs(line.y-28.),60.-line.y));
        float bounce=exp(-dot(toLamp,toLamp)*.005)*smoothstep(9.,16.,line.x);
        totalEmissiveRadiance+=diffuseColor.rgb*vec3(.154,.102,.068)*bounce;
        diffuseColor.rgb*=.64+.36*smoothstep(.09,1.24,height+texture2D(map,vMapUv*.37).g*.36);
      `,
      );
    };
    return mat;
  }
  return { stone, metal, paving, finish };
}

export function vehicleFinish(o, m, maps) {
  if (m.name === 'Rubber') tyreRubber(m);
  if (m.name === 'Paint') {
    weld(o.geometry);
    m.normalMap = m.map = null;
    carPaint(m);
  }
}

export function tyreRubber(m) {
  Object.assign(m, { roughness: 0.94, metalness: 0, normalMap: null, roughnessMap: null, envMapIntensity: 0.35 });
  m.userData.surface = 'rubber';
  return m;
}
// Metallic paint in three layers: a base that darkens as it turns away, flakes
// that each face their own way, and lacquer with the faint ripple of a sprayed
// finish. Road film dulls the lacquer along the sills.
export function carPaint(m) {
  Object.assign(m, { metalness: 0.42, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.045, envMapIntensity: 5 });
  Object.assign(m.userData, { surface: 'coat', exact: true });
  m.customProgramCacheKey = () => 'lacquer';
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vPaint;\nvoid main() {\n  vPaint=position;');
    shader.fragmentShader =
      `varying vec3 vPaint;
float paintHash(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}
float paintNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec4 a=vec4(paintHash(i),paintHash(i+vec3(1.,0.,0.)),paintHash(i+vec3(0.,1.,0.)),paintHash(i+vec3(1.,1.,0.)));
  vec4 b=vec4(paintHash(i+vec3(0.,0.,1.)),paintHash(i+vec3(1.,0.,1.)),paintHash(i+vec3(0.,1.,1.)),paintHash(i+vec3(1.)));
  vec4 c=mix(a,b,f.z);vec2 d=mix(c.xy,c.zw,f.y);return mix(d.x,d.y,f.x);}
float film;
` +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
      film=smoothstep(.62,.12,vPaint.y+.3*paintNoise(vPaint*vec3(5.,9.,3.)))*(.45+.55*paintNoise(vPaint*24.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.047,.038),film*.62);
      roughnessFactor=mix(roughnessFactor,.88,film*.8);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
      float flop=abs(dot(normal,normalize(vViewPosition)));
      diffuseColor.rgb*=mix(.58,1.12,flop*flop);
      float flakes=1.-smoothstep(1.4,6.,length(vViewPosition));
      if(flakes>0.){
        vec3 id=floor(vPaint*850.);
        vec3 tip=vec3(paintHash(id),paintHash(id+17.),paintHash(id+31.))-.5;
        normal=normalize(normal+tip*.42*flakes*step(.45,paintHash(id+53.))*(1.-film));
      }`,
        )
        .replace(
          '#include <clearcoat_normal_fragment_maps>',
          `#include <clearcoat_normal_fragment_maps>
      vec3 peel=vec3(paintNoise(vPaint*170.),paintNoise(vPaint*170.+31.),paintNoise(vPaint*170.+67.))-.5;
      clearcoatNormal=normalize(clearcoatNormal+peel*.034*(1.-smoothstep(3.,11.,length(vViewPosition))));`,
        )
        .replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat*=1.-film*.85;
        material.clearcoatRoughness=mix(material.clearcoatRoughness,.5,film*.7);
      #endif`,
        );
  };
  return m;
}

// Smooth panels across the seams that UV islands left in them.
export function weld(geometry) {
  // Weld only nearly aligned normals across coincident UV seam vertices.
  const { position, normal } = geometry.attributes;
  const groups = new Map(),
    n = new T.Vector3(),
    sum = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    const k = [position.getX(i), position.getY(i), position.getZ(i)]
    .map((v) => Math.round(v * 10000))
    .join('/');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(i);
  }
  const old = normal.clone(),
    other = new T.Vector3();
  for (const ids of groups.values())
    if (ids.length > 1)
    for (const i of ids) {
      n.fromBufferAttribute(old, i);
      sum.setScalar(0);
      for (const j of ids) if (n.dot(other.fromBufferAttribute(old, j)) > 0.89) sum.add(other);
      sum.normalize();
      normal.setXYZ(i, sum.x, sum.y, sum.z);
    }
}

// Lamps are drawn into: a black housing with projector bowls, an LED blade and
// a ribbed lens, set back behind the glass so they shift as you walk past.
export function lampLayout(geometry) {
  const { position } = geometry.attributes, lamp = new Float32Array(position.count * 4), box = { [-1]: [9, -9, 9, -9], 1: [9, -9, 9, -9] };
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), b = box[x < 0 ? -1 : 1];
    b[0] = Math.min(b[0], Math.abs(x)); b[1] = Math.max(b[1], Math.abs(x)); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y);
  }
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), b = box[x < 0 ? -1 : 1], w = Math.max(0.02, b[1] - b[0]), h = Math.max(0.02, b[3] - b[2]);
    lamp.set([(Math.abs(x) - b[0]) / w, (position.getY(i) - b[2]) / h, w / h, x < 0 ? -h : h], i * 4);
  }
  geometry.setAttribute('lampAt', new T.BufferAttribute(lamp, 4));
}
export function lampMaterial(m, rear) {
  m.customProgramCacheKey = () => 'lamp' + rear;
  const clear = (m.userData.clear = { value: 0 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.clearLens = clear;
    shader.vertexShader = shader.vertexShader.replace(
      'void main() {',
      'attribute vec4 lampAt;varying vec4 vLamp;varying vec3 vLampEye,vLampN;\nvoid main() {\n vLamp=lampAt;vLampEye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-position;vLampN=normal;',
    );
    shader.fragmentShader =
      'uniform float clearLens;varying vec4 vLamp;varying vec3 vLampEye,vLampN;\nfloat blob(vec2 p,float r,float s){return 1.-smoothstep(r-s,r+s,length(p));}\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `if(vLamp.z>0.){
        float h=abs(vLamp.w),side=sign(vLamp.w);
        vec3 eye=normalize(vLampEye);
        vec2 back=-vec2(eye.x*side,eye.y)/max(abs(eye.z),.3)*${rear ? '.02' : '.05'}/h;
        vec2 p=vec2(vLamp.x*vLamp.z,vLamp.y),q=p+back,f=p+back*.35;
        float wide=vLamp.z,px=fwidth(p.y)+.004;
        vec3 lit=outgoingLight,c=vec3(.012,.013,.016);
        ${
          rear
            ? `// Rows of LEDs behind red acrylic, with a brighter outline.
        vec2 g=fract(q*vec2(9.,9.))-.5;
        float led=exp(-dot(g,g)*16.),rim=1.-smoothstep(.05,.1,min(min(f.x,wide-f.x),min(f.y,1.-f.y)));
        c=lit*(.05+.42*led+.75*rim);
        if(clearLens>.5){
          // Clear lens: a fluted chrome bowl with two red bulbs standing in it.
          float flute=.5+.5*sin(q.x*62.),fall=.35+.65*smoothstep(0.,1.,q.y);
          c=vec3(.2,.21,.225)*(.3+.7*flute*flute)*fall;
          c=mix(c,vec3(.32,.33,.35),rim*.6);
          for(int i=0;i<2;i++){
            vec2 o=q-vec2(wide*(i==0?.28:.72),.5);
            float r=length(o);
            c=mix(c,vec3(.03,.012,.012),smoothstep(.27+px,.27-px,r)*.7);
            c+=lit*(.75*blob(o,.17,.05)+.12*exp(-r*r*14.));
          }
        }`
            : `// Two projectors in chromed bowls and a light blade along the lower edge.
        for(int i=0;i<2;i++){
          vec2 o=q-vec2(wide*(i==0?.32:.7),.56);
          float r=length(o),bowl=smoothstep(.4+px,.4-px,r),R=i==0?1.:.55;
          c=mix(c,vec3(.16,.17,.19)*(.45+.55*sin(r*70.))*(1.-r)+lit*.05*R,bowl);
          c=mix(c,vec3(.02),smoothstep(px,-px,abs(r-.25)-.02));
          c+=lit*R*(1.3*blob(o,.15,.09)+.16*exp(-r*r*26.));
        }
        float blade=smoothstep(.045+px,.045-px,abs(f.y-.15-.07*f.x/wide))*step(.06,f.x/wide)*step(f.x/wide,.96);
        c+=lit*.75*blade;`
        }
        float gloss=pow(1.-abs(dot(normalize(vLampN),eye)),4.);
        outgoingLight=c*(.9+.1*sin(p.x*140.))+vec3(.05,.06,.08)*(.12+gloss*2.);
      }${rear ? 'else if(clearLens>.5)outgoingLight=vec3(.17,.175,.185)+outgoingLight*.16;' : ''}
      #include <opaque_fragment>`,
      );
  };
  return m;
}
