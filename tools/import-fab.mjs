#!/usr/bin/env node
// Brings downloaded Fab packs into the game. Give it the .zip or .glb files, or
// a folder of them:
//
//   node tools/import-fab.mjs ~/Downloads/weapons-free.zip ~/Downloads/burned-out-cars.zip
//
// Models are copied to assets/imports and listed in its manifest.json, where you
// can swap which model stands for which car, or add "turn": 1, 2 or 3 to rotate
// one that faces the wrong way in quarter turns. Needs no packages.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '../assets/imports'), list = join(out, 'manifest.json');
// Checked in order, so a sniper rifle is not taken for an assault rifle.
const guns = [
  [/shot ?gun/, 'Pump Shotgun'], [/sniper|hunting ?rifle/, 'Hunting Rifle'], [/revolver|magnum/, 'Magnum'], [/assault|rifle/, 'Carbine'],
  [/hockey/, 'Hockey Stick'], [/base ?ball|\bbat\b/, 'Slugger'], [/\baxe\b|hatchet/, 'Axe'], [/knife/, 'Hunting Knife'],
];
const cars = [
  [/muscle/, 'Brawler'], [/hyper/, 'Vanta'], [/hatch/, 'Pixie'], [/rally/, 'Rallye'], [/\bgt\b/, 'Kestrel GT'],
];
const garage = ['Brawler', 'Vanta', 'Pixie', 'Piebald', 'Kestrel GT', 'Rallye', 'Mule', 'Azure', 'Nightjar', 'Ember'];
const words = (s) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-.\d]+/g, ' ').toLowerCase();
const match = (table, s) => table.find(([test]) => test.test(words(s)))?.[1];

const temp = [], found = [];
function look(path, from) {
  if (!existsSync(path)) return console.error('Not found:', path);
  if (statSync(path).isDirectory()) return readdirSync(path).filter((f) => !f.startsWith('.') && f !== '__MACOSX').forEach((f) => look(join(path, f), from ?? basename(path)));
  const kind = extname(path).toLowerCase();
  if (kind === '.glb') found.push({ path, pack: from ?? '' });
  else if (kind === '.zip') {
    const dir = mkdtempSync(join(tmpdir(), 'fab-'));
    temp.push(dir);
    execFileSync('unzip', ['-q', '-o', path, '-d', dir]);
    look(dir, basename(path));
  } else if (['.fbx', '.gltf', '.obj'].includes(kind)) skipped.push(basename(path));
}
const skipped = [];
// Names of the separate objects in a file, or none when it is all one thing.
function objects(path) {
  const data = readFileSync(path);
  if (data.toString('latin1', 0, 4) !== 'glTF') throw Error('not a GLB file');
  const json = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
  const packed = (json.extensionsRequired ?? []).find((e) => /draco|basisu/i.test(e));
  if (packed) throw Error('uses ' + packed + ', which the game cannot read');
  const solid = (i) => json.nodes[i].mesh !== undefined || (json.nodes[i].children ?? []).some(solid);
  let level = (json.scenes[json.scene ?? 0].nodes ?? []).filter(solid);
  while (level.length === 1 && json.nodes[level[0]].mesh === undefined) level = (json.nodes[level[0]].children ?? []).filter(solid);
  // The loader rewrites names the same way.
  return level.map((i) => (json.nodes[i].name ?? '').replace(/\s/g, '_').replace(/[[\]./:]/g, ''));
}
const inputs = process.argv.slice(2);
if (!inputs.length) {
  console.log('Usage: node tools/import-fab.mjs <zip, glb or folder> ...');
  process.exit(1);
}
let done = 0;
try {
  inputs.forEach((p) => look(p));
  mkdirSync(out, { recursive: true });
  const manifest = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : { guns: {}, cars: {}, burnt: [] }, spare = [], report = [];
  for (const { path, pack } of found.sort((a, b) => a.path.localeCompare(b.path))) {
    const file = basename(path).replace(/[^\w.-]+/g, '-'), label = pack + ' ' + basename(path, extname(path));
    let names;
    try {
      names = objects(path);
    } catch (e) {
      console.error(`Skipped ${basename(path)}: ${e.message}`);
      continue;
    }
    const one = (kind, name, entry) => {
      if (kind === 'burnt') {
        if (!manifest.burnt.some((b) => b.file === entry.file && b.node === entry.node)) manifest.burnt.push(entry);
      } else manifest[kind][name] = entry;
      report.push(`${kind === 'burnt' ? 'Burnt car' : name}  <-  ${entry.file}${entry.node ? ' / ' + entry.node : ''}`);
    };
    // A file with several guns or cars in it is split by object; parts of one car are not.
    const armed = names.filter((n) => match(guns, n)), parts = names.some((n) => /wheel|tire|tyre|body|door|glass/i.test(n));
    const ruined = /burn|wreck/i.test(label), weapon = /weapon|gun/i.test(label);
    if (ruined) {
      if (names.length > 1 && names.length <= 6 && !parts) names.forEach((node) => one('burnt', '', { file, node }));
      else one('burnt', '', { file });
    } else if (armed.length > 1) armed.forEach((node) => one('guns', match(guns, node), { file, node }));
    else if (match(guns, basename(path)) || armed.length || weapon) {
      const name = match(guns, basename(path)) ?? (armed[0] && match(guns, armed[0]));
      if (!name) {
        console.error('No place for', basename(path));
        continue;
      }
      one('guns', name, { file });
    } else if (names.length > 1 && !parts) names.forEach((node) => spare.push({ entry: { file, node }, name: match(cars, node) }));
    else spare.push({ entry: { file }, name: match(cars, basename(path)) });
    copyFileSync(path, join(out, file));
    done++;
  }
  // Cars named for what they are go first; the rest fill the remaining places.
  const free = new Set(garage), seat = (o, name) => {
    free.delete(name);
    manifest.cars[name] = o.entry;
    report.push(`${name}  <-  ${o.entry.file}${o.entry.node ? ' / ' + o.entry.node : ''}`);
  };
  const rest = spare.filter((o) => !(o.name && free.has(o.name) && (seat(o, o.name), true)));
  for (const o of rest) {
    const [name] = free;
    if (name) seat(o, name);
    else console.error('No place left for', o.entry.node ?? o.entry.file);
  }
  writeFileSync(list, JSON.stringify(manifest, null, 2) + '\n');
  if (skipped.length) console.error(`${skipped.length} fbx, gltf or obj files ignored. ${done ? '' : 'Download the glb version of the pack instead.'}`);
  console.log(report.join('\n') || 'Nothing imported.');
} finally {
  for (const dir of temp) rmSync(dir, { recursive: true, force: true });
}
