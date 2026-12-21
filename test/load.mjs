// Loads the app scripts listed in index.html into a sandbox so the pure logic can be tested
// without a browser. Each file runs as its own script in one shared global scope, the same way
// the browser runs <script src> tags. The DOM is stubbed; js/main.js (init/render) is left out.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const files = [...html.matchAll(/<script src="([^"?]+)(?:\?[^"]*)?"><\/script>/g)].map(m => m[1]).filter(f => f !== 'js/main.js');
if (!files.length) throw new Error('No <script src> tags found in index.html');
const sources = files.map(f => [f, readFileSync(new URL(f, root), 'utf8')]);

const EXPORTS = ['parseNum', 'numOf', 'ocrNums', 'parseData', 'outPerPass', 'outsOf', 'pickRecipe',
  'expand', 'newAcc', 'cheapest', 'shopPlan', 'shopPol', 'hasRecipe', 'buyStation', 'recCost', 'simplex', 'planInv', 'invOptions', 'simPlan', 'topProducts', 'planFlow', 'visitPlan', 'lev', 'DATA_VER', 'REF', 'ui',
  'HULLS', 'MODS', 'MOD', 'hullOf', 'UPG', 'upHull', 'upgPrice', 'upgSpent', 'renderShip', 'emptyFit', 'stdFit', 'cleanFit', 'fitStats', 'fitScore', 'roleOff', 'optimize', 'fitCost', 'relevant', 'SLOTS', 'RECS', 'ymode', 'sanitize',
  'MINP', 'sellPct', 'sellEst', 'sellRev', 'calibStock', 'sellBatch', 'nstock', 'NSTOCK', 'depth', 'price', 'best', 'invPrice', 'tradeRows', 'tradeQty', 'jumpCost', 'jumpCostAuto', 'roundTrips', 'ordCalc', 'MSTOCK', 'ORDERS', 'CAT_MASS', 'jumps', 'ordParse', 'ordProcess', 'ordBest', 'recRows', 'chainOf', 'save', 'valueInv', 'batchPlan', 'valResults', 'valAt', 'sellFrom', 'nowCount', 'HSTOCK', 'SYSINFO', 'MARKUP', 'NOBUY', 'JUMPS', 'mk', 'consDay', 'MCONS', 'hstock', 'buyCost', 'bestQty', 'buyPrice', 'colItems', 'colNetNeed', 'colNetSet', 'colPieces', 'colPlanId', 'colBalance', 'colSet', 'renderColony', 'COL_B', 'mineRank', 'mineOres', 'planWith',
  'CAT_STOCK', 'CAT_REF', 'CAT_VOL', 'MARKET', 'FIXED', 'DEPTH_SCALE', 'GAME_VER', 'depthF', 'pilotF', 'STATIONS'];

export function load() {
  const store = new Map();
  const ctx = {
    console, Intl, Math, Date, JSON, Float64Array, Float32Array, Map, Set, Promise, setTimeout, clearTimeout,
    document: {addEventListener() {}, getElementById: () => null, documentElement: {dataset: {}}},
    localStorage: {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k)},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const [f, src] of sources) vm.runInContext(src, ctx, {filename: f});
  vm.runInContext(`globalThis.__app = {${EXPORTS.join(', ')},
  get state() { return state; }, set state(v) { state = v; }, defaults};`, ctx, {filename: 'exports'});
  return ctx.__app;
}
