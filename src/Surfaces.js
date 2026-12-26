import * as T from 'three';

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
  const stone = generate(false),
    metal = generate(true);
  function finish(color, options = {}) {
    const maps = options.metalness ? metal : stone;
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
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      #ifdef USE_INSTANCING
        vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vec2 tile=uv*vec2(abs(normal.x)>.65?size.z:size.x,abs(normal.y)>.65?size.z:size.y)*.26+instanceMatrix[3].xz*.31;
        vMapUv=tile;vNormalMapUv=tile;vRoughnessMapUv=tile;vMetalnessMapUv=tile;vAoMapUv=tile;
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
  return { stone, metal, finish };
}

export function vehicleFinish(o, m, maps) {
  if (m.name === 'Rubber') {
    m.roughness = 0.99;
    m.roughnessMap = maps.stone.packed;
    m.normalMap = maps.stone.normalMap;
    m.normalScale.setScalar(0.46);
    m.metalness = 0;
  }
  if (m.name === 'Paint') {
    // Weld only nearly aligned normals across coincident UV seam vertices.
    const { position, normal } = o.geometry.attributes;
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
    m.metalness = 0.57;
    m.roughness = 0.256;
    m.clearcoat = 1;
    m.clearcoatRoughness = 0.164;
    m.normalMap = maps.metal.normalMap;
    m.normalScale.setScalar(0.055);
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      float speck=texture2D(normalMap,vNormalMapUv*6.).r;
      float flake=smoothstep(.55,.70,speck);
      diffuseColor.rgb*=.98+.18*flake;
      roughnessFactor+=.035-.089*flake;`,
      );
    };
  }
}
