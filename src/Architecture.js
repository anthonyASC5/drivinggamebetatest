import * as T from 'three';

// Reusable chamfered footprint with independent UVs for each elevation.
export function shell() {
  const a = 0.445,
    path = [
      [-a, 0.5],
      [a, 0.5],
      [0.5, a],
      [0.5, -a],
      [a, -0.5],
      [-a, -0.5],
      [-0.5, -a],
      [-0.5, a],
    ];
  const p = [],
    uv = [],
    idx = [];
  for (let i = 0; i < 8; i++) {
    const [x, z] = path[i],
      [u, v] = path[(i + 1) % 8],
      k = p.length / 3;
    p.push(x, -0.5, z, u, -0.5, v, u, 0.5, v, x, 0.5, z);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  for (const y of [-0.5, 0.5]) {
    const start = p.length / 3;
    for (const [x, z] of path) {
      p.push(x, y, z);
      uv.push(x + 0.5, z + 0.5);
    }
    for (let j = 1; j < 7; j++) idx.push(start, start + j + (y < 0 ? 1 : 0), start + j + (y > 0 ? 1 : 0));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export function glazing(tint, grime, lit = 0.145) {
  const m = new T.MeshStandardMaterial({
    color: tint,
    metalness: 0.42,
    roughness: 0.26,
    envMapIntensity: 0.48,
  });
  if (lit !== 0.145) m.customProgramCacheKey = () => 'glazing' + lit;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.grime = { value: grime };
    shader.vertexShader =
      'varying vec2 gridUV;varying vec3 wallPoint,wallAxis;varying float building;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      // Turned with the building; unrotated city blocks come out unchanged.
      mat3 turned=mat3(modelMatrix)*mat3(normalize(instanceMatrix[0].xyz),normalize(instanceMatrix[1].xyz),normalize(instanceMatrix[2].xyz));
      wallAxis=turned*normal;
      wallPoint=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      building=dot(instanceMatrix[3].xz,vec2(.317,.911));
      float bays=abs(normal.x*normal.z)>.2?1.:4.+floor(fract(sin(building)*4923.7)*9.);
      gridUV=uv*vec2(bays,max(1.,floor(length(instanceMatrix[1].xyz)/3.35+.5)));
    `,
      );
    shader.fragmentShader =
      `uniform sampler2D grime;
      varying vec2 gridUV;varying vec3 wallPoint,wallAxis;varying float building;
      float hash(vec2 p){
        vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      vec2 pane=fract(gridUV), id=floor(gridUV)+building;
      vec2 du=min(pane,1.-pane);
      float rand=hash(id),seed=hash(id+19.);
      vec3 eye=normalize(cameraPosition-wallPoint);
      float facing=max(.09,dot(eye,wallAxis));
      vec3 right=cross(vec3(0,1,0),wallAxis);
      vec2 slope=-vec2(dot(right,eye),eye.y)/facing;
      // Parallax-correct intersection with the room behind each pane.
      vec2 exitPlane=(step(vec2(0.),slope)-pane)/(slope+vec2(.00001));
      float reach=min(min(exitPlane.x,exitPlane.y),.84);
      vec2 interior=pane+slope*reach;
      float depth=clamp(reach,.0,.84);
      float curtain=smoothstep(seed*.27,seed*.27+.018,du.x);
      float blinds=1.-step(.85-rand*.53,pane.y)*step(.53,fract(pane.y*13.))*(1.-smoothstep(.025,.09,fwidth(gridUV.y)));
      float table=step(.25,interior.x)*step(interior.x,.79)*step(interior.y,.23+seed*.19);
      float cabinet=step(interior.x,.22)*step(interior.y,.63);
      float room=mix(.32,1.,depth)*mix(.17,1.,curtain)*mix(.3,1.,blinds)*(1.-max(table,cabinet)*.91);
      float glass=smoothstep(.075,.092,du.x)*smoothstep(.135,.157,du.y)*step(abs(wallAxis.y),.2);
      glass*=mix(.28,1.,smoothstep(.005,.016,abs(pane.x-.5)));
      float haze=texture2D(grime,gridUV*.31).r;
      float fresnel=.04+.96*pow(1.-clamp(facing,0.,1.),5.);
      vec3 tint=exp(-vec3(.27,.12,.09)*(.4+depth)/facing);
      float on=step(${(1 - lit).toFixed(3)},hash(id+8.));
      vec3 light=mix(vec3(.42,.61,.79),vec3(1.,.57,.25),step(.21,seed));
      float distant=smoothstep(.15,.74,max(fwidth(gridUV.x),fwidth(gridUV.y)));
      totalEmissiveRadiance=light*on*mix(.19,1.2,rand)*mix(glass*room,.13,distant)*tint*(1.-fresnel);
      diffuseColor.rgb*=mix(vec3(.33),tint*(.35+haze*.3),glass);
      roughnessFactor=mix(.86,.12+haze*.18,glass);
    `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor=glass*(.36+.52*fresnel);',
        );
  };
  return m;
}

export function architecture(scene, box, block, corners, maps, rand) {
  const shape = shell();
  const glass = [0x43555b, 0x3c454d, 0x514d49, 0x3b4e50, 0x384049].map((c) => glazing(c, maps.stone.map));
  const cornice = maps.finish(0x77726a),
    frame = maps.finish(0x596068, { metalness: 0.63 });
  const cap = maps.finish(0x48505a, { metalness: 0.41 });
  const parapet = maps.finish(0x9c9687),
    slab = maps.finish(0x625953);
  const trimCells = new Map();
  function tower(x, z, w, d, h, near = false) {
    const style = Math.floor(rand() * 5),
      floors = Math.max(1, Math.round((h - 4.4) / 3.35));
    // Parameters vary independently so neighboring buildings have different
    // bay spacing, parapets and setbacks while sharing render materials.
    const story = 3.05 + rand() * 0.62,
      height = 4.4 + floors * story;
    const bays = 4 + Math.floor(rand() * 6),
      projection = 0.26 + rand() * 0.78;
    const roofWidth = 0.23 + rand() * 0.36,
      roofDepth = 0.27 + rand() * 0.31;
    if (near) block(x, z, w + 0.6, d + 0.6);
    const step = floors > 6 ? Math.floor(floors * (0.54 + 0.23 * rand())) : floors;
    box(glass[(style + 1) % 5], x, 2.2, z, w + 0.6, 4.4, d + 0.6, 0, shape);
    box(parapet, x, 4.29, z, w + 1.8, 0.44, d + 1.8, 0, shape);
    for (const upper of [false, true]) {
      if (upper && step === floors) continue;
      const count = upper ? floors - step : step;
      const breadth = w - (upper ? 3 + style * 0.8 : 0),
        length = d - (upper ? 4 + style * 0.4 : 0);
      const y = 4.4 + (upper ? step * story : 0),
        size = count * story;
      box(glass[style], x, y + size / 2, z, breadth, size, length, 0, shape);
      box(cornice, x, y + size, z, breadth + 1.05, 0.67, length + 1.05, 0, shape);
      if (!near) continue;
      for (const alongX of [true, false])
        for (const sign of [-1, 1]) {
          const axis = alongX ? z : x,
            edge = axis + (sign * (alongX ? length : breadth)) / 2;
          const street = Math.abs(edge - Math.round(edge / 120) * 120) < 25;
          const span = (alongX ? breadth : length) * 0.89;
          // Recessed glazing sits behind the slab edge and full-height piers.
          function part(mat, u, cy, v, width, thick, depth) {
            const at = edge + sign * v;
            const key = Math.floor((x + 60) / 120) + 10 * Math.floor((z + 60) / 120);
            if (!trimCells.has(key)) trimCells.set(key, []);
            trimCells
              .get(key)
              .push([
                alongX ? x + u : at,
                cy,
                alongX ? at : z + u,
                alongX ? width : depth,
                thick,
                alongX ? depth : width,
                mat,
              ]);
          }
          for (let j = 0; j <= bays; j++) {
            const offset = span * (j / bays - 0.5);
            part(style % 2 ? frame : slab, offset, y + size / 2, 0.19, 0.28 + style * 0.05, size, projection);
            if (!upper) part(cornice, offset, 2.1, 0.48, 0.44, 4.2, 0.7);
          }
          for (let j = 0; j < count; j++) {
            const base = y + j * story;
            part(style % 2 ? slab : cornice, 0, base, 0.17, span, 0.81, 0.57);
            if (street && j % 3 === style % 3) {
              const u = span * (style % 2 ? 0.21 : -0.21);
              part(cornice, u, base + 0.34, 0.99, span * 0.38, 0.19, 2);
              for (const k of [-1, 1]) part(frame, u + k * span * 0.184, base + 0.94, 1.11, 0.095, 1.13, 1.6);
              for (let r = -4; r <= 4; r++)
                part(frame, u + r * span * 0.046, base + 0.94, 1.9, 0.068, 1.1, 0.068);
              part(frame, u, base + 1.44, 1.9, span * 0.38, 0.094, 0.1);
            }
          }
          if (upper || !street) continue;
          part(frame, 0, 3.54, 1.2, 5.1, 0.23, 2.4);
          part(frame, 0, 1.71, 0.41, 0.13, 3.4, 0.17);
          part(slab, 0, 0.15, 0.63, span, 0.32, 0.9);
          const offset = span * (2 / 7 - 0.5) + 0.72;
          corners.push(
            alongX
              ? { x: x + offset, z: edge + sign * 0.92, yaw: sign > 0 ? Math.PI : 0 }
              : { x: edge + sign * 0.92, z: z + offset, yaw: (-sign * Math.PI) / 2 },
          );
        }
    }
    const roof = height + 0.42;
    box(cap, x - w * 0.14, roof + 1.7, z, w * roofWidth, 3.4, d * roofDepth, 0, shape);
    if (!near) return;
    box(frame, x + w * 0.23, roof + 0.65, z, 3.6, 1.3, 5);
    for (let j = 0; j < 5; j++) box(slab, x + w * 0.23, roof + 0.25 + j * 0.21, z + 2.52, 3.49, 0.072, 0.14);
    box(frame, x + w * 0.11, roof + 0.55, z + 3, 6, 0.81, 0.85);
    box(slab, x - w * 0.19, roof + 3, z - 2, 0.62, 5.8, 0.62);
    if (h > 60) box(frame, x, roof + 7, z, 0.26, 14, 0.26);
  }
  function finish() {
    const chunks = [],
      tmp = new T.Object3D();
    for (const entries of trimCells.values()) {
      const mesh = new T.InstancedMesh(new T.BoxGeometry(), maps.finish(0xffffff), entries.length);
      entries.forEach(([x, y, z, w, h, d, m], i) => {
        tmp.position.set(x, y, z);
        tmp.scale.set(w, h, d);
        tmp.updateMatrix();
        mesh.setMatrixAt(i, tmp.matrix);
        mesh.setColorAt(i, m.color);
      });
      mesh.computeBoundingBox();
      mesh.layers.set(1);
      scene.add(mesh);
      chunks.push(mesh);
    }
    return (camera) => {
      for (const mesh of chunks) mesh.visible = mesh.boundingBox.distanceToPoint(camera.position) < 112;
    };
  }
  return { tower, finish };
}
