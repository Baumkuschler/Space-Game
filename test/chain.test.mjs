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
