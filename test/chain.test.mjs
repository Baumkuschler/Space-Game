import {test, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

const app = load();
const R = (id, out, yld, ing, extra = {}) => ({id, out, yield: yld, where: 'Fabrik', exact: false, secs: 10, fee: 0,
  ing: Object.entries(ing).map(([good, qty]) => ({good, qty})), ...extra});

/* Toy chain: 1 Widget = 2 Plate + 1 Bolt; 2 Plate per pass from 3 Ore; 4 Bolt per pass from 1 Ore + 1 Coal */
function toy() {
  const s = app.defaults();
  s.goods = ['Widget', 'Plate', 'Bolt', 'Ore', 'Coal'].map(n => ({id: n, name: n, vol: 1, cat: 'Zwischenprodukt'}));
  s.recipes = [
    R('w', 'Widget', 1, {Plate: 2, Bolt: 1}, {secs: 60, fee: 100}),
    R('p', 'Plate', 2, {Ore: 3}, {secs: 20, fee: 10}),
    R('b', 'Bolt', 4, {Ore: 1, Coal: 1}, {secs: 8, fee: 4}),
  ];
  s.prices = {};
  return s;
}
beforeEach(() => { app.state = toy(); app.ui.hst = '*'; });

test('expand resolves a chain down to raw materials', () => {
  const a = app.expand('Widget', 1, [], app.newAcc());
  assert.deepEqual({...a.raw}, {Ore: 3 + 0.25, Coal: 0.25});
  assert.deepEqual({...a.made}, {Widget: 1, Plate: 2, Bolt: 1});
  assert.equal(a.fee, 100 + 10 + 1);
  assert.equal(a.secs, 60 + 20 + 2);
});

test('expand scales linearly with quantity', () => {
  const one = app.expand('Widget', 1, [], app.newAcc()), ten = app.expand('Widget', 10, [], app.newAcc());
  for (const g of Object.keys(one.raw)) assert.ok(Math.abs(ten.raw[g] - 10 * one.raw[g]) < 1e-9, g);
  assert.ok(Math.abs(ten.fee - 10 * one.fee) < 1e-9);
});

test('expand treats goods without a recipe as raw', () => {
  const a = app.expand('Ore', 5, [], app.newAcc());
  assert.deepEqual({...a.raw}, {Ore: 5});
  assert.deepEqual({...a.made}, {});
});

test('expand stops on recipe cycles instead of recursing forever', () => {
  app.state.recipes.push(R('loop', 'Ore', 1, {Plate: 1}));
  const a = app.expand('Widget', 1, [], app.newAcc());
  assert.ok(a.raw.Ore > 0 || a.raw.Plate > 0);
});

test('outPerPass applies refinery and on-board smelter yield, rounded down', () => {
  assert.equal(app.outPerPass({yield: 7, exact: true, where: 'Raffinerie'}), 7);
  assert.equal(app.outPerPass({yield: 7, exact: false, where: 'Raffinerie'}), 6);
  assert.equal(app.outPerPass({yield: 7, exact: false, where: 'Schmelze an Bord'}), 4);
  assert.equal(app.outPerPass({yield: 7, exact: false, where: 'Fabrik'}), 7);
});

test('cheapest buys an intermediate when that beats making it', () => {
  const st = app.state.stations[0].id;
  app.state.prices = {[`Ore|${st}`]: {buy: 10, sell: 10, ts: 0}, [`Coal|${st}`]: {buy: 10, sell: 10, ts: 0}, [`Plate|${st}`]: {buy: 5, sell: 5, ts: 0}};
  const c = app.cheapest('Widget', [], true);
  /* Plate: buy 5 < make (3*10+10)/2 = 20; Bolt: make (10+10+4)/4 = 6 */
  assert.equal(c.cost, 100 + 2 * 5 + 6);
  assert.deepEqual({...c.buys}, {Plate: 2, Ore: 0.25, Coal: 0.25});
});

test('cheapest returns null when an ingredient has no price and no recipe', () => {
  assert.equal(app.cheapest('Widget', [], true), null);
});

test('real data: every raw good of a full chain has no usable single-output recipe', () => {
  app.state = app.defaults();
  for (const T of ['Solarzelle I', 'Antriebskern', 'Rumpfsegment']) {
    const a = app.expand(T, 1, [], app.newAcc());
    assert.ok(Object.keys(a.raw).length > 0, T);
    for (const g of Object.keys(a.raw)) assert.equal(app.pickRecipe(g, []), null, `${T}: ${g}`);
  }
});

test('real data: parseData builds goods with categories and unique recipe ids', () => {
  const {goods, recipes} = app.parseData();
  assert.ok(goods.length > 100 && recipes.length > 100);
  assert.equal(new Set(recipes.map(r => r.id)).size, recipes.length);
  const cat = Object.fromEntries(goods.map(g => [g.id, g.cat]));
  assert.equal(cat['Silikatgestein'], 'Erz');
  assert.equal(cat['Eisen'], 'Zwischenprodukt');
  assert.equal(cat['Treibstoff (CO/O₂)'], 'Treibstoff');
  for (const r of recipes) for (const i of r.ing) assert.ok(i.qty > 0 && cat[i.good], `${r.label}: ${i.good}`);
});

test('shopPlan buys a finished intermediate when that is cheaper than making it, and lists it separately', () => {
  app.state.prices = {'Widget|a': {buy: 1000}, 'Plate|a': {buy: 5}, 'Ore|a': {buy: 100}, 'Coal|a': {buy: 10}};
  app.state.stations = [{id: 'a', name: 'A', system: 'A'}];
  const rows = [{n: 'Widget', q: 2, buy: 1000, build: null}];
  rows[0].build = app.cheapest('Widget', [], true).cost;
  assert.ok(rows[0].build < rows[0].buy);
  const p = app.shopPlan(rows);
  assert.equal(p.makeL.length, 1);
  assert.equal(p.buys.Plate, 4);            /* 2 Widgets × 2 Plate, bought finished */
  assert.equal(p.buys.Ore, 1);              /* one Bolt pass (4 Bolts) needs 1 Ore + 1 Coal */
  assert.equal(p.made.Plate, undefined);
  assert.equal(p.made.Bolt, 2);
  assert.equal(p.runs.Bolt, 1);
  assert.equal(p.extra.Bolt, 2);
  assert.equal(p.fee, 2 * 100 + 4);
  assert.ok(app.hasRecipe('Plate') && !app.hasRecipe('Ore'));
});

test('shopPlan makes the intermediate when buying it costs more', () => {
  app.state.prices = {'Plate|a': {buy: 5000}, 'Bolt|a': {buy: 5000}, 'Ore|a': {buy: 1}, 'Coal|a': {buy: 1}};
  app.state.stations = [{id: 'a', name: 'A', system: 'A'}];
  const rows = [{n: 'Widget', q: 1, buy: 100000, build: app.cheapest('Widget', [], true).cost}];
  const p = app.shopPlan(rows);
  assert.equal(p.buys.Plate, undefined);
  assert.deepEqual({...p.made}, {Plate: 2, Bolt: 1});
  assert.equal(p.buyL.length, 0);
});

test('shopPol "buy" buys finished intermediates even when making them is cheaper; a single override flips one good back', () => {
  app.state.prices = {'Plate|a': {buy: 5000}, 'Bolt|a': {buy: 5000}, 'Ore|a': {buy: 1}, 'Coal|a': {buy: 1}};
  app.state.stations = [{id: 'a', name: 'A', system: 'A'}];
  const rows = [{n: 'Widget', q: 1, buy: null, build: app.cheapest('Widget', [], true).cost}];
  const p = app.shopPlan(rows, app.shopPol('buy', {}));
  assert.equal(p.makeL.length, 1);          /* the module itself is not for sale, so it is built */
  assert.deepEqual({...p.buys}, {Plate: 2, Bolt: 1});
  assert.deepEqual({...p.made}, {});
  const q = app.shopPlan(rows, app.shopPol('buy', {Plate: 'make'}));
  assert.equal(q.buys.Plate, undefined);
  assert.equal(q.made.Plate, 2);
  assert.equal(q.buys.Bolt, 1);
});

test('shopPol "buy" buys a whole module when a trader sells it; override "make" builds it instead', () => {
  app.state.prices = {'Widget|a': {buy: 100000}, 'Plate|a': {buy: 5000}, 'Bolt|a': {buy: 5000}, 'Ore|a': {buy: 1}, 'Coal|a': {buy: 1}};
  app.state.stations = [{id: 'a', name: 'A', system: 'A'}];
  const rows = [{n: 'Widget', q: 1, buy: 100000, build: app.cheapest('Widget', [], true).cost}];
  assert.equal(app.shopPlan(rows, app.shopPol('buy', {})).buyL.length, 1);
  assert.equal(app.shopPlan(rows).buyL.length, 0);
  const m = app.shopPlan(rows, app.shopPol('buy', {Widget: 'make'}));
  assert.equal(m.makeL.length, 1);
  assert.equal(m.buys.Plate, 2);           /* the parts still follow "buy" */
});

test('shopPlan adds up all modules and counts whole passes', () => {
  app.state.prices = {'Plate|a': {buy: 5000}, 'Bolt|a': {buy: 5000}, 'Ore|a': {buy: 1}, 'Coal|a': {buy: 1}};
  app.state.stations = [{id: 'a', name: 'A', system: 'A'}];
  const b = app.cheapest('Widget', [], true).cost;
  const p = app.shopPlan([{n: 'Widget', q: 3, buy: null, build: b}]);
  /* 3 Widgets: 6 Plate = 3 passes (9 Ore), 3 Bolt = 1 pass (1 Ore, 1 Coal, 1 Bolt left) */
  assert.deepEqual({...p.runs}, {Widget: 3, Plate: 3, Bolt: 1});
  assert.deepEqual({...p.buys}, {Ore: 10, Coal: 1});
  assert.deepEqual({...p.extra}, {Bolt: 1});
  assert.equal(p.fee, 3 * 100 + 3 * 10 + 4);
  assert.equal(p.secs, 3 * 60 + 3 * 20 + 8);
});
