// Fetches the CC0 models the game uses from Poly Haven and packs them into
// assets/props/*.glb: one named node per piece, simplified, WebP textures.
//
//   npm i --no-save @gltf-transform/core@4 @gltf-transform/functions@4 \
//     @gltf-transform/extensions@4 meshoptimizer sharp
//   node tools/props.mjs <download folder> [bundle ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { center, dedup, flatten, join, mergeDocuments, meshopt, prune, simplify, textureCompress, unpartition, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../assets/props');
const folder = path.resolve(process.argv[2]), wanted = process.argv.slice(3);
const facade = 'modular_urban_apartments_facade';
const module = (name, ...parts) => ({ name, from: facade, parts, tex: 1024, budget: 1400 });
// name, source model, triangle budget, texture size, and which nodes to keep.
const bundles = {
  rooms: [
    { name: 'gothicBed', from: 'GothicBed_01', budget: 9000, tex: 1024 }, { name: 'ironBed', from: 'old_bed_frame', budget: 12000 },
    { name: 'armChair', from: 'ArmChair_01', budget: 5000 }, { name: 'greenChair', from: 'GreenChair_01', budget: 4000 }, { name: 'rockingChair', from: 'Rockingchair_01', budget: 6000 },
    { name: 'loungeChair', from: 'mid_century_lounge_chair', budget: 6000, tex: 1024 }, { name: 'modernChair', from: 'modern_arm_chair_01', budget: 6000 }, { name: 'yokeChair', from: 'chinese_armchair', budget: 3000 },
    { name: 'ottoman', from: 'Ottoman_01', budget: 3000 }, { name: 'carvedStand', from: 'ClassicNightstand_01', budget: 2000 }, { name: 'paintedStand', from: 'painted_wooden_nightstand', budget: 1000 },
    { name: 'pineStand', from: 'side_table_01', budget: 1500 }, { name: 'tallTable', from: 'side_table_tall_01', budget: 4000 }, { name: 'console', from: 'ClassicConsole_01', budget: 7000 },
    { name: 'gothicCommode', from: 'GothicCommode_01', budget: 3900 }, { name: 'longCommode', from: 'chinese_commode', budget: 5000, tex: 1024 },
    { name: 'dialSet', from: 'Television_01', budget: 1900 }, { name: 'cubeSet', from: 'television_02', budget: 2300 },
    { name: 'plainCase', from: 'vintage_suitcase', parts: ['vintage_suitcase_01'], budget: 5000 }, { name: 'travelledCase', from: 'vintage_suitcase', parts: ['vintage_suitcase_02'], budget: 5000 },
    { name: 'succulent', from: 'potted_plant_04', budget: 5000 }, { name: 'cushions', from: 'throw_pillows_01', budget: 4000 }, { name: 'alarmClock', from: 'alarm_clock_01', budget: 3500 },
    { name: 'vase', from: 'ceramic_vase_01', budget: 2000 }, { name: 'boombox', from: 'boombox', budget: 6000 }, { name: 'archMirror', from: 'ornate_mirror_01', budget: 6000 },
  ],
  street: [
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ name: 'rock' + n, from: 'rock_moss_set_01', parts: ['rock_moss_set_01_rock0' + n], budget: 2600, tex: 1024 })),
    { name: 'boulder', from: 'namaqualand_boulder_04', budget: 5000, tex: 1024 },
    { name: 'shutter', from: 'rollershutter_door', parts: ['rollershutter_door$'], tex: 1024 }, { name: 'taggedShutter', from: 'rollershutter_door', parts: ['rollershutter_door_graffiti'], tex: 1024 },
    { name: 'taggedWindow', from: 'rollershutter_window_01', parts: ['rollershutter_window_01_graffiti'], tex: 1024 },
    { name: 'aircon', from: 'exterior_aircon_unit', parts: ['exterior_aircon_unit$'], budget: 5000, tex: 1024 }, { name: 'rustyAircon', from: 'exterior_aircon_unit', parts: ['exterior_aircon_unit_rusted'], budget: 5000, tex: 1024 },
    module('stoop', 'wall_door_centered_large_01$', 'door_centered_large_01$'), module('sash', 'wall_window_centered_small_02$', 'window_centered_small_02$'),
    module('pair', 'wall_window_centered_double_02$', 'window_centered_double_02$'), module('wide', 'wall_window_centered_large_02$', 'window_centered_large_02$'),
    module('attic', 'wall_window_centered_double_03$', 'window_centered_double_03$'), module('cornice', 'cornice_standard_standard_01$'), module('crown', 'crown_standard_standard_01$'), module('plinth', 'base_standard_01$'),
  ],
  cabin: [
    { name: 'duck', from: 'rubber_duck_toy', budget: 3500 }, { name: 'torch', from: 'pastic_torch_6v', budget: 4300 },
    { name: 'cassette', from: 'portable_cassette_player', budget: 6000 },
  ],
};
async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'game-asset-fetch/1.0' } });
  if (!r.ok) throw Error(r.status + ' ' + url);
  return Buffer.from(await r.arrayBuffer());
}
async function download(name) {
  const root = path.join(folder, name), file = path.join(root, name + '.gltf');
  if (fs.existsSync(file)) return file;
  const { gltf } = JSON.parse(await get('https://api.polyhaven.com/files/' + name)), pack = gltf['1k'].gltf;
  for (const [rel, { url }] of [...Object.entries(pack.include), [name + '.gltf', pack]]) {
    const to = path.resolve(root, rel);
    if (!to.startsWith(root + path.sep) || !url.startsWith('https://dl.polyhaven.org/')) throw Error('Unexpected file ' + rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, await get(url));
  }
  return file;
}
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const count = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
async function piece({ name, from, parts, budget = 1e9, tex = 512 }) {
  const doc = await io.read(await download(from)), root = doc.getRoot(), scene = root.listScenes()[0];
  const keep = parts?.map((p) => new RegExp('^' + p));
  for (const node of root.listNodes()) {
    if (node.getMesh() && keep && !keep.some((k) => k.test(node.getName()))) node.dispose();
    // Modules keep their own corner as origin so that they tile.
    else if (from === facade) node.setTranslation([0, 0, 0]);
  }
  await doc.transform(prune(), flatten(), join({ keepNamed: false }), weld());
  const before = count(doc);
  if (before > budget) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: budget / before, error: 0.012 }));
  if (from !== facade) await doc.transform(center({ pivot: 'below' }));
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 84 }), prune());
  // The kit's terracotta is mixed down to a neutral stone that each house can tint.
  for (const m of root.listMaterials()) {
    const map = m.getBaseColorTexture();
    if (from === facade && map && /plaster|trim_01/.test(m.getName())) map.setImage(await sharp(map.getImage()).modulate({ saturation: 0.3, brightness: 1.45 }).webp({ quality: 84 }).toBuffer());
  }
  const group = doc.createNode(name);
  for (const child of scene.listChildren()) group.addChild(child);
  scene.addChild(group);
  console.log(name.padEnd(16), before, '->', Math.round(count(doc)));
  return doc;
}
fs.mkdirSync(out, { recursive: true });
for (const [bundle, list] of Object.entries(bundles)) {
  if (wanted.length && !wanted.includes(bundle)) continue;
  const all = new Document(), scene = all.createScene(bundle);
  for (const item of list) {
    mergeDocuments(all, await piece(item));
    for (const s of all.getRoot().listScenes()) {
      if (s === scene) continue;
      for (const n of s.listChildren()) scene.addChild(n);
      s.dispose();
    }
  }
  await all.transform(dedup(), prune(), unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const file = path.join(out, bundle + '.glb');
  await io.write(file, all);
  console.log(bundle, (fs.statSync(file).size / 1e6).toFixed(1) + ' MB');
}
