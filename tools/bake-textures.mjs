// Renders the procedural PBR sets of src/Textures.js as PNGs, the larger ones at
// 2K. Run tools/compress-textures.mjs on the result.
// Serve the project first, then: node tools/bake-textures.mjs http://127.0.0.1:8000/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = process.argv[2] || 'http://127.0.0.1:8000/', out = process.argv[3] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../assets/textures');
const names = ['herringbone', 'facingBrick', 'bark', 'limestone', 'soil', 'damask', 'runner', 'carpet', 'marble', 'bathTile', 'veneer', 'planks', 'plaster', 'linen', 'tufted', 'pegboard', ...[1, 2, 3, 4, 5, 6].map((n) => 'litWindow:' + n)];
fs.mkdirSync(out, { recursive: true });
const index = {}, browser = await chromium.launch({ channel: 'chromium' });
const work = names.slice();
await Promise.all(Array.from({ length: 5 }, async () => {
  const page = await browser.newPage();
  await page.route('**/__bake.html', (r) => r.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/vendor/three-0.174.0/three.module.min.js","three/addons/":"/vendor/three-0.174.0/"}}</script>' }));
  await page.goto(root + '__bake.html');
  while (work.length) {
    const [name, arg] = work.shift().split(':');
    const { key, files } = await page.evaluate(async ([name, arg]) => {
      const lib = await import('/src/Textures.js');
      lib.bake.scale = 2;
      const set = arg ? lib[name](+arg) : lib[name](), files = {};
      for (const slot of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) {
        if (!set[slot]) continue;
        const { data, width, height } = set[slot].image, c = new OffscreenCanvas(width, height);
        c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
        const blob = await c.convertToBlob({ type: 'image/png' });
        files[slot] = await new Promise((done) => {
          const reader = new FileReader();
          reader.onload = () => done(reader.result.split(',')[1]);
          reader.readAsDataURL(blob);
        });
      }
      return { key: lib.keyOf(set), files };
    }, [name, arg]);
    index[key] = Object.keys(files);
    for (const [slot, data] of Object.entries(files)) fs.writeFileSync(path.join(out, `${key}-${{ map: 'c', normalMap: 'n', roughnessMap: 'o', emissiveMap: 'e' }[slot]}.png`), Buffer.from(data, 'base64'));
  }
}));
await browser.close();
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index));
console.log(Object.keys(index).length, 'sets,', (fs.readdirSync(out).reduce((a, f) => a + fs.statSync(path.join(out, f)).size, 0) / 1e6).toFixed(1), 'MB');
