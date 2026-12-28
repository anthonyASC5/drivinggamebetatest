// Long building work hands the page back every few milliseconds, so menus stay
// alive and the bar keeps moving. A message is quicker than a timer.
const { port1, port2 } = new MessageChannel(), waiting = [];
port1.onmessage = () => waiting.shift()?.();
let since = 0;
export function breathe() {
  if (performance.now() - since < 10) return;
  return new Promise((done) => {
    waiting.push(() => ((since = performance.now()), done()));
    port2.postMessage(0);
  });
}
// Small local servers drop a connection now and then. Ask again before giving up,
// unless the server answered: a missing file stays missing.
export async function persist(load, tries = 3) {
  for (let n = 1; ; n++) {
    try {
      return await load();
    } catch (e) {
      if (n >= tries || e.response) throw e;
      await new Promise((done) => setTimeout(done, 150 * n));
    }
  }
}
