import * as T from 'three';
import { loadModel } from './Models.js';

// Models brought in with tools/import-fab.mjs. The manifest says which file and
// node stands in for which gun or car; without an entry the built-in one is used.
let list;
export const manifest = () => (list ??= fetch('assets/imports/manifest.json').then((r) => r.json()).catch(() => ({ guns: {}, cars: {}, burnt: [] })));
const files = new Map();
async function node({ file, node: name }) {
  if (!files.has(file)) files.set(file, loadModel('assets/imports/' + file));
  const scene = await files.get(file);
  if (!scene) return null;
  const found = name ? scene.getObjectByName(name) : scene;
  if (!found) console.warn('Import has no node called', name, file);
  return found ?? null;
}
const size = new T.Vector3(), centre = new T.Vector3(), want = new T.Vector3(), middle = new T.Vector3();
// Scale and place a model into the box the built-in one fills. `turn` is in
// quarter turns about the vertical, for files that face another way.
export async function brought(entry, box) {
  const source = await node(entry);
  if (!source) return null;
  const inner = new T.Group(), outer = new T.Group(), copy = source.clone(true);
  source.updateWorldMatrix(true, false);
  copy.matrix.copy(source.matrixWorld);
  copy.matrix.decompose(copy.position, copy.quaternion, copy.scale);
  inner.add(copy);
  outer.add(inner);
  outer.updateMatrixWorld(true);
  new T.Box3().setFromObject(inner).getSize(size);
  inner.rotation.y = ((size.x > size.z ? 1 : 0) + (entry.turn ?? 0)) * (Math.PI / 2);
  outer.updateMatrixWorld(true);
  const now = new T.Box3().setFromObject(inner);
  now.getSize(size);
  now.getCenter(centre);
  box.getSize(want);
  box.getCenter(middle);
  const k = want.z / (size.z || 1);
  inner.scale.setScalar(k);
  inner.position.set(middle.x - centre.x * k, box.min.y - now.min.y * k, middle.z - centre.z * k);
  outer.updateMatrixWorld(true);
  outer.traverse((o) => {
    if (o.isMesh && !o.geometry.index) o.geometry.setIndex([...Array(o.geometry.attributes.position.count).keys()]);
    if (o.isMesh && !o.geometry.attributes.normal) o.geometry.computeVertexNormals();
  });
  return outer;
}
