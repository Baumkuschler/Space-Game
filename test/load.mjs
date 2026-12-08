// Loads the inline <script> from index.html into a sandbox so the pure logic can be tested
// without a browser. The DOM is stubbed; the start-up block (init/render) is cut off.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const START = '/* ---- Start ---- */';
if (!script.includes(START)) throw new Error('Start marker not found in index.html');
const body = script.slice(0, script.indexOf(START));

const EXPORTS = ['parseNum', 'numOf', 'ocrNums', 'parseData', 'outPerPass', 'outsOf', 'pickRecipe',
  'expand', 'newAcc', 'cheapest', 'recCost', 'simplex', 'planInv', 'lev', 'DATA_VER', 'REF', 'ui',
  'HULLS', 'MODS', 'MOD', 'hullOf', 'emptyFit', 'stdFit', 'cleanFit', 'fitStats', 'fitScore', 'roleOff', 'optimize', 'fitCost', 'relevant', 'SLOTS', 'RECS', 'ymode', 'sanitize',
  'MINP', 'sellPct', 'sellEst', 'sellRev', 'calibDepth', 'depth', 'price', 'best', 'invPrice', 'tradeRows', 'save'];

export function load() {
  const store = new Map();
  const ctx = {
    console, Intl, Math, Date, JSON, Float64Array, Float32Array, Map, Set, Promise, setTimeout, clearTimeout,
    document: {addEventListener() {}, getElementById: () => null, documentElement: {dataset: {}}},
    localStorage: {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(body + `
;globalThis.__app = {${EXPORTS.join(', ')},
  get state() { return state; }, set state(v) { state = v; }, defaults};`, ctx, {filename: 'index.html'});
  return ctx.__app;
}
