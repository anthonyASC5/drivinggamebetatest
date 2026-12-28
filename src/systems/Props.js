import * as T from 'three';
import { loadModel } from './Models.js';

// Scanned furniture, rocks and street pieces from Poly Haven (CC0), packed by
// tools/props.mjs. Each bundle holds one named node per piece.
const pieces = new Map();
export const loadProps = () =>
  Promise.all(['rooms', 'street', 'cabin'].map(async (bundle) => {
    const scene = await loadModel(`assets/props/${bundle}.glb`);
    for (const piece of [...(scene?.children ?? [])]) {
      piece.removeFromParent();
      piece.updateMatrixWorld(true);
      pieces.set(piece.name, piece);
    }
  }));
// A placed copy sharing geometry and materials. A piece that failed to load is an empty group.
export function prop(name, { layer = 1, shadow = false } = {}) {
  const o = pieces.get(name)?.clone() ?? new T.Group();
  o.traverse((q) => {
    q.layers.set(layer);
    q.castShadow = shadow;
    q.receiveShadow = shadow;
  });
  return o;
}
// The meshes of a piece, for instancing: geometry, material and place within it.
export function meshes(name) {
  const list = [];
  pieces.get(name)?.traverse((o) => o.isMesh && list.push({ geometry: o.geometry, material: o.material, matrix: o.matrixWorld.clone() }));
  return list;
}
