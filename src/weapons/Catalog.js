// Every weapon's numbers in one place. Delay is seconds between attacks, reach
// is metres, and knock is the shove that a hit gives.
export const weapons = {
  Fists: { melee: true, damage: 16, delay: 0.42, reach: 1.7, knock: 1.6, swing: 'jab', sound: 'punch' },
  Knife: { melee: true, damage: 38, delay: 0.36, reach: 1.75, knock: 1, swing: 'stab', sound: 'slice' },
  Karambit: { melee: true, damage: 30, delay: 0.25, reach: 1.65, knock: 0.8, swing: 'slash', sound: 'slice' },
  Bat: { melee: true, damage: 52, delay: 0.74, reach: 2.25, knock: 6, swing: 'sweep', sound: 'crack', arc: 2 },
  Crowbar: { melee: true, damage: 66, delay: 0.9, reach: 2.05, knock: 3.6, swing: 'chop', sound: 'crack' },
  Katana: { melee: true, damage: 96, delay: 0.52, reach: 2.45, knock: 2, swing: 'slash', sound: 'slice', arc: 3 },
  'Desert Eagle': { pistol: true, mag: 7, damage: 105, delay: 0.39, kick: 0.6, climb: 0.116, noise: 2.4, reload: 1.9, zoom: 46, spread: 1, price: 0 },
  Akimbo: { pistol: true, mag: 14, damage: 105, delay: 0.13, kick: 0.6, climb: 0.09, noise: 2.4, reload: 2.3, zoom: 60, spread: 1.3 },
  'AK-47': { auto: true, mag: 30, damage: 39, delay: 0, kick: 0.064, climb: 0.0085, noise: 1.35, reload: 2.2, zoom: 41, spread: 1, price: 500 },
  M4: { auto: true, mag: 30, damage: 36, delay: 0.074, kick: 0.05, climb: 0.0065, noise: 1.2, reload: 2.1, zoom: 41, spread: 0.85, price: 900 },
  P90: { auto: true, mag: 50, damage: 28, delay: 0.065, kick: 0.04, climb: 0.005, noise: 1.1, reload: 2.4, zoom: 44, spread: 1.1, price: 700 },
  LMG: { auto: true, mag: 80, damage: 44, delay: 0.11, kick: 0.08, climb: 0.009, noise: 1.8, reload: 3.4, zoom: 44, spread: 1.35, price: 1200 },
  Sniper: { mag: 5, damage: 190, delay: 0.95, kick: 0.5, climb: 0.05, noise: 2.6, reload: 2.8, zoom: 20, spread: 0.5 },
  // The packs on the dealer's wall.
  Magnum: { pistol: true, mag: 6, damage: 128, delay: 0.55, kick: 0.75, climb: 0.13, noise: 2.5, reload: 2.2, zoom: 44, spread: 0.7, price: 650, voice: 'eagle' },
  'MAC-10': { auto: true, mag: 32, damage: 24, delay: 0.052, kick: 0.05, climb: 0.0095, noise: 1.2, reload: 1.8, zoom: 56, spread: 1.6, price: 600, voice: 'P90' },
  'AKS-74U': { auto: true, mag: 30, damage: 34, delay: 0.082, kick: 0.062, climb: 0.0085, noise: 1.4, reload: 2, zoom: 46, spread: 1.15, price: 850, voice: 'M4' },
  Carbine: { auto: true, mag: 28, damage: 43, delay: 0.098, kick: 0.055, climb: 0.007, noise: 1.3, reload: 2.1, zoom: 40, spread: 0.8, price: 1100, voice: 'AK-47' },
  'AS VAL': { auto: true, silent: true, mag: 20, damage: 41, delay: 0.068, kick: 0.045, climb: 0.007, noise: 0.18, reload: 2, zoom: 42, spread: 0.75, price: 1600, voice: 'pop' },
  'Pump Shotgun': { mag: 6, pellets: 8, range: 30, damage: 27, delay: 0.88, kick: 0.6, climb: 0.075, noise: 2.6, reload: 2.9, zoom: 58, spread: 1, price: 950, voice: 'shotgun' },
  'Hunting Rifle': { mag: 4, damage: 160, delay: 1.1, kick: 0.45, climb: 0.05, noise: 2.5, reload: 2.6, zoom: 24, spread: 0.5, price: 1300, voice: 'Sniper' },
  'Hunting Knife': { melee: true, damage: 44, delay: 0.4, reach: 1.75, knock: 1, swing: 'stab', sound: 'slice', price: 150 },
  Bayonet: { melee: true, damage: 50, delay: 0.46, reach: 1.9, knock: 1.1, swing: 'stab', sound: 'slice', price: 220 },
  Slugger: { melee: true, damage: 46, delay: 0.64, reach: 2.25, knock: 6.4, swing: 'sweep', sound: 'crack', arc: 2, price: 180 },
  'Hockey Stick': { melee: true, damage: 40, delay: 0.6, reach: 2.6, knock: 4.6, swing: 'sweep', sound: 'crack', arc: 3, price: 160 },
  Axe: { melee: true, damage: 92, delay: 1.02, reach: 2.1, knock: 3.8, swing: 'chop', sound: 'slice', price: 400 },
  Grenade: { launcher: true, thrown: true, pistol: true, mag: 1, damage: 300, blast: 6, delay: 0.7, kick: 0.5, climb: 0, noise: 0.2, reload: 0.75, zoom: 66, spread: 0.6, price: 120 },
  'Grenade Launcher': { launcher: true, mag: 6, damage: 320, blast: 6.2, delay: 0.85, kick: 0.7, climb: 0.06, noise: 3, reload: 3.6, zoom: 52, spread: 0.6 },
  'Gravity-9': { gravity: true, mag: 9, damage: 280, delay: 1.55, kick: 0.45, climb: 0.02, noise: 1.6, reload: 2.7, zoom: 56, spread: 0.3 },
};
export const melee = (name) => !!weapons[name]?.melee;

// Workbench parts. Each option is [name, note, price, effect on the numbers].
const x = (o) => o;
export const fittings = {
  optic: ['Optic', ['Iron sights', 'As issued', 0, x({})], ['Red dot', 'Clear view', 350, x({ zoom: 0.94, spread: 0.85, sight: 0.052 })], ['Holographic', 'Fast to aim', 550, x({ zoom: 0.88, spread: 0.78, aim: 1.35, sight: 0.056 })], ['Combat scope', '3× magnified', 800, x({ zoom: 0.58, spread: 0.62, aim: 0.85, sight: 0.058 })]],
  muzzle: ['Muzzle', ['Bare', 'As issued', 0, x({})], ['Flash hider', 'Tighter spread', 200, x({ spread: 0.86 })], ['Compensator', 'Less climb', 400, x({ climb: 0.55, kick: 0.75 })], ['Suppressor', 'Barely heard', 650, x({ noise: 0.12, damage: 0.94, spread: 0.92 })]],
  magazine: ['Magazine', ['Standard', 'As issued', 0, x({})], ['Quick-pull', 'Faster reload', 250, x({ reload: 0.68 })], ['Extended', 'Half as much again', 500, x({ mag: 1.5, reload: 1.12 })]],
  grip: ['Underbarrel', ['Bare rail', 'As issued', 0, x({})], ['Vertical grip', 'Less climb', 300, x({ climb: 0.68 })], ['Angled grip', 'Faster to aim', 300, x({ aim: 1.4, climb: 0.88 })], ['Laser', 'Steady from the hip', 450, x({ hip: 0.45 })]],
  stock: ['Stock', ['Standard', 'As issued', 0, x({})], ['Light', 'Move faster', 300, x({ pace: 1.08, climb: 1.12 })], ['Heavy', 'Hits harder', 600, x({ damage: 1.18, climb: 0.8, pace: 0.95 })]],
};
export const finishes = [['Factory', null], ['Graphite', '#2b2f34'], ['Desert', '#a58a5e'], ['Olive', '#4c5338'], ['Ember', '#8e2416'], ['Cobalt', '#1f4a86'], ['Arctic', '#dfe5e8'], ['Gold', '#d3a13a']];
const long = ['optic', 'muzzle', 'magazine', 'grip', 'stock'];
export const accepts = {
  'Desert Eagle': ['optic', 'muzzle', 'magazine'], Akimbo: ['muzzle', 'magazine'], 'AK-47': long, M4: long, P90: ['optic', 'muzzle', 'magazine', 'grip'], LMG: long, Magnum: ['optic'], 'MAC-10': ['optic', 'muzzle', 'magazine'], 'AKS-74U': ['optic', 'magazine', 'grip', 'stock'], Carbine: long, 'AS VAL': ['optic', 'magazine', 'grip', 'stock'], 'Pump Shotgun': ['optic', 'stock'], 'Hunting Rifle': ['muzzle', 'magazine', 'stock'], Sniper: ['muzzle', 'magazine'], 'Grenade Launcher': ['optic'], 'Gravity-9': [],
};
export const blank = () => ({ optic: 0, muzzle: 0, magazine: 0, grip: 0, stock: 0, finish: null });
export function figures(name, build = blank(), tune = { damage: 39, rpm: 420 }) {
  const base = weapons[name], out = { ...base, aim: 1, hip: 1, pace: 1, sight: 0 };
  if (name === 'AK-47') {
    out.delay = 60 / tune.rpm;
    out.damage = tune.damage;
  }
  for (const k of accepts[name] ?? [])
    for (const [stat, v] of Object.entries(fittings[k][(build[k] || 0) + 1]?.[3] ?? {})) out[stat] = stat === 'sight' ? v : out[stat] * v;
  out.mag = Math.round(out.mag || 0);
  return out;
}
// Bars for the workbench and the inventory, each from 0 to 1.
export function gauges(name, build, tune) {
  const f = figures(name, build, tune), rate = 1 / Math.max(0.05, f.delay);
  return f.melee
    ? [['Damage', f.damage / 110], ['Speed', rate / 4.2], ['Reach', (f.reach - 1.3) / 1.3], ['Knockback', f.knock / 6.5]]
    : [['Damage', (f.damage * (f.pellets ?? 1)) / 220], ['Fire rate', rate / 19], ['Control', 1 - Math.min(0.95, f.climb * 6 + f.spread * 0.18)], ['Magazine', f.mag / 100], ['Reload', 1.35 / f.reload]];
}
