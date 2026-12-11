import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

const app = load();

test('colony stages: 9, 20 and 35 buildings in total', () => {
  const st = app.colItems();
  assert.equal(JSON.stringify(st.map(s => s.items.length)), '[9,13,13]');
  const ids = st.flatMap(s => s.items.map(x => x.id));
  assert.equal(new Set(ids).size, 35);
  assert.equal(ids.filter(i => i.startsWith('pod#')).length, 12);
});

test('colony balance of the full build: power positive, clones cover the work slots', () => {
  const have = {};
  for (const s of app.colItems()) for (const x of s.items) have[x.id] = true;
  const b = app.colBalance(have);
  assert.equal(b.n, 35);
  assert.equal(b.kw, 37);
  assert.ok(Math.abs(b.need - 119 / 3) < 1e-9);
  assert.ok(Math.abs(b.clones - 46.8) < 1e-9);
});

test('colony: no clones without a clone center, ticks are saved in state', () => {
  assert.equal(app.colBalance({'pod#1': true}).clones, 0);
  app.state = app.defaults();
  app.colSet('admin#1', true);
  assert.equal(app.state.colony.have['admin#1'], true);
  app.colSet('admin#1', false);
  assert.equal(app.state.colony.have['admin#1'], undefined);
  assert.equal(app.sanitize({colony: 5}).colony.have && typeof app.sanitize({colony: 5}).colony.have, 'object');
  assert.match(app.renderColony(), /Stufe 3/);
});

test('colony corridor network: need per stage and what is missing', () => {
  const n3 = app.colNetNeed(3, {k: 3, g: 60});
  assert.equal(n3.k, 5); assert.equal(n3.g, 45); assert.equal(n3.missK, 2); assert.equal(n3.missG, 0);
  assert.equal(app.colNetNeed(1, {k: 3, g: 60}).missK, 0);
  assert.equal(app.colNetNeed(2, {k: 3, g: 60}).missK, 1);
  assert.equal(app.colNetNeed(1, {k: 0, g: 0}).g, 17); assert.equal(app.colNetNeed(2, {k: 0, g: 0}).g, 33);
  assert.equal(app.colNetNeed(3, {seg: 1, spur: 0}).g, 9); assert.equal(app.colNetNeed(3, {k: 3, g: 40, seg: 5, spur: 2}).missG, 46 + 35 - 40 - 36 + 36);
  app.state = app.defaults(); app.colNetSet('k', '3'); app.colNetSet('g', 60);
  assert.equal(app.state.colony.net.k, 3); assert.equal(app.state.colony.net.g, 60);
  app.colNetSet('seg', '4'); assert.equal(app.state.colony.net.seg, 4); assert.equal(app.state.colony.net.k, 3);
});
test('colony pieces per building add up to the stage totals', () => {
  const st = app.colItems();
  for (const stock of [{}, {seg: 5, spur: 2}]) for (const s of st) {
    const sum = s.items.reduce((a, x) => a + app.colPieces(x.id, stock), 0);
    const prev = s.n > 1 ? app.colNetNeed(s.n - 1, stock).g : 0;
    assert.equal(sum, app.colNetNeed(s.n, stock).g - prev);
  }
  assert.equal(app.colPlanId('Gewächshaus Kraut 4'), 'ghH#4'); assert.equal(app.colPlanId('Kuppel 3'), 'dome#3'); assert.equal(app.colPlanId('Mühle'), 'mill#1');
});
