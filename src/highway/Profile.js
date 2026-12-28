// What Unlimited Drive remembers between visits: car, credits, parts, records.
// The highway has its own three cars, free from the start; the rest are Dead City's.
export const cars = ['Audi', 'Audi R8', 'Lamborghini'];
const START = 30000;
const KEY = 'dcd.unlimited.v1';
const blank = { credits: START, granted: true, best: 0, car: 'Audi R8', stages: {}, records: { distance: 0, overtakes: 0, nears: 0, speed: 0, combo: 0 }, options: {} };
let data;
export function profile() {
  if (!data) {
    data = structuredClone(blank);
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved) {
        data = { ...data, ...saved, records: { ...blank.records, ...saved.records } };
        // Saves from before the starting credits get them once, on top.
        if (!saved.granted) data.credits = (saved.credits || 0) + START;
        delete data.cars;
        if (!cars.includes(data.car)) data.car = blank.car;
        save();
      }
    } catch {}
  }
  return data;
}
export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile()));
  } catch {}
}
