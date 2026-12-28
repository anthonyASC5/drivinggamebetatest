// One loading bar for everything. It is moved by the compositor rather than by
// script, so it keeps gliding while the page is busy, and it is paced by how
// long the same load took last time on this machine.
const $ = (id) => document.getElementById(id);
const key = 'dcd.load.v1';
let past = {};
try {
  past = JSON.parse(localStorage.getItem(key)) ?? {};
} catch {
  // No record; the defaults below will do.
}
const usual = { boot: 4500, highway: 3000, city: 900 };
let job = 'boot', t0 = 0, marks = {};
const bars = () => [...document.querySelectorAll('.gauge b')];
// Where the bar stands, worked out rather than read back from the page.
let plan = { from: 0, start: 0, rest: 1 };
function position() {
  const late = performance.now() - plan.start, goal = Math.max(plan.from, 0.96);
  return late < plan.rest ? plan.from + ((goal - plan.from) * late) / plan.rest : goal + (0.995 - goal) * Math.min(1, (late - plan.rest) / 15000);
}
function glide(frames, options) {
  for (const b of bars()) {
    const old = b.getAnimations();
    // Timed from now, not from whenever a busy page next draws.
    b.animate(frames, { fill: 'both', ...options }).startTime = performance.now();
    for (const a of old) a.cancel();
  }
}
const at = (x) => `scaleX(${x})`;
export const loader = {
  begin(name) {
    job = name;
    t0 = performance.now();
    marks = {};
    glide([{ transform: at(0) }, { transform: at(0) }], { duration: 1 });
    this.at(0);
  },
  // `u` is how far along we are; the clock says how long the rest should take.
  at(u, text) {
    if (text) for (const id of ['loading', 'boot']) $(id).querySelector('span').textContent = text;
    const now = performance.now() - t0, last = past[job], total = last?.total ?? usual[job] ?? 3000;
    marks[u] = now;
    const reached = last?.marks[u] ?? total * u, rest = Math.max(250, total - reached), from = u ? position() : 0;
    plan = { from, start: performance.now(), rest };
    // On time it arrives at 96%; if it runs late it still creeps on.
    glide([{ transform: at(from), offset: 0 }, { transform: at(Math.max(from, 0.96)), offset: rest / (rest + 15000) }, { transform: at(0.995), offset: 1 }], { duration: rest + 15000 });
  },
  async done() {
    past[job] = { total: performance.now() - t0, marks };
    try {
      localStorage.setItem(key, JSON.stringify(past));
    } catch {
      // Private windows simply use the defaults again.
    }
    glide([{ transform: at(position()) }, { transform: at(1) }], { duration: 180, easing: 'ease-out' });
    if (!$('loading').hidden) await new Promise((r) => setTimeout(r, 190));
    $('loading').hidden = $('boot').hidden = true;
  },
  cover(on) {
    $('loading').hidden = !on;
  },
  fail(text) {
    $('loading').hidden = false;
    $('loading').querySelector('span').textContent = text;
  },
};
