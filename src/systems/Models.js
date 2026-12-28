import * as T from 'three';
import { persist } from './Pace.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Missing files leave the caller on its built-in fallback.
export async function loadModel(url) {
  try {
    const { scene } = await persist(() => loader.loadAsync(url));
    scene.updateMatrixWorld(true);
    return scene;
  } catch (e) {
    console.warn('Model unavailable', url, e);
    return null;
  }
}
// Any attribute, packed or interleaved, as a plain run of floats.
export function floats(a) {
  const inter = a.isInterleavedBufferAttribute, from = inter ? a.data.array : a.array, n = a.itemSize, stride = inter ? a.data.stride : n, offset = inter ? a.offset : 0;
  if (from instanceof Float32Array && !inter) return from;
  const out = new Float32Array(a.count * n), unit = !a.normalized ? 1 : { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 }[from.constructor.name] ?? 1;
  for (let i = 0, k = 0; i < a.count; i++) for (let j = 0; j < n; j++) out[k++] = Math.max(from[i * stride + offset + j] / unit, -1 - 1e9 * (unit === 1));
  return out;
}
// Expand a possibly quantized mesh into plain floats in the space of its root.
export function flatten(mesh, root) {
  const matrix = new T.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld),
    normals = new T.Matrix3().getNormalMatrix(matrix),
    source = mesh.geometry,
    { position, normal } = source.attributes;
  const p = floats(position).slice(), n = floats(normal).slice(), e = matrix.elements, k = normals.elements;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2], a = n[i], b = n[i + 1], c = n[i + 2];
    p[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
    p[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    p[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    const u = k[0] * a + k[3] * b + k[6] * c, v = k[1] * a + k[4] * b + k[7] * c, w = k[2] * a + k[5] * b + k[8] * c, s = 1 / (Math.hypot(u, v, w) || 1);
    n[i] = u * s;
    n[i + 1] = v * s;
    n[i + 2] = w * s;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(p, 3));
  g.setAttribute('normal', new T.BufferAttribute(n, 3));
  if (source.attributes.uv) g.setAttribute('uv', source.attributes.uv);
  g.setIndex(new T.BufferAttribute(Uint32Array.from(source.index.array), 1));
  return g;
}
