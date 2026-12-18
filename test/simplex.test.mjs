import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

const app = load();
const close = (got, want, msg) => want.forEach((w, i) => assert.ok(Math.abs(got[i] - w) < 1e-7, `${msg ?? ''} x[${i}]=${got[i]} want ${w}`));
const dot = (c, x) => c.reduce((s, v, i) => s + v * x[i], 0);

test('simplex solves a textbook LP', () => {
  /* max 3x + 5y, x <= 4, 2y <= 12, 3x + 2y <= 18  ->  x=2, y=6, z=36 */
  const x = app.simplex([3, 5], [[1, 0], [0, 2], [3, 2]], [4, 12, 18]);
  close(x, [2, 6]);
  assert.ok(Math.abs(dot([3, 5], x) - 36) < 1e-7);
});

test('simplex returns zero when no variable pays', () => {
  close(app.simplex([-1, 0], [[1, 1]], [10]), [0, 0]);
});

test('simplex returns null for an unbounded problem', () => {
  /* x - y <= 1 lets y grow without limit */
  assert.equal(app.simplex([0, 1], [[1, -1]], [1]), null);
});

test('simplex handles degenerate constraints (b = 0) without cycling', () => {
  const x = app.simplex([2, 3, -1, -12], [[-2, -9, 1, 9], [1 / 3, 1, -1 / 3, -2], [1, 1, 1, 1]], [0, 0, 1]);
  assert.ok(x, 'expected a solution');
  [[-2, -9, 1, 9], [1 / 3, 1, -1 / 3, -2], [1, 1, 1, 1]].forEach((row, i) => assert.ok(dot(row, x) <= [0, 0, 1][i] + 1e-7));
  x.forEach(v => assert.ok(v >= -1e-9));
});

test('simplex solution is feasible on a recipe-style LP', () => {
  /* goods rows: ingredient use (+) minus output (-) must stay within stock */
  const A = [[3, 0], [-2, 1], [0, 1]], b = [30, 0, 4], c = [5, 40];
  const x = app.simplex(c, A, b);
  A.forEach((row, i) => assert.ok(dot(row, x) <= b[i] + 1e-7, `row ${i}`));
  close(x, [10, 4]);
});

test('planInv never uses more stock than the inventory holds', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Erwartungen bei flachen Märkten (Tiefe 1)
  app.ui.inv = {pb: 'base', wh: {Fabrik: true, Raffinerie: true, 'Schmelze an Bord': true, Labor: true}};
  app.state.inv = {Silikatgestein: 600, 'Eisen-Nickel-Erz': 400, 'Kohlenstoff-Erz': 200};
  const p = app.planInv();
  assert.ok(!p.error);
  for (const [g, used] of Object.entries(p.cons)) {
    const have = (app.state.inv[g] || 0) + (p.prod[g] || 0);
    assert.ok(used <= have + 1e-9, `${g}: used ${used}, had ${have}`);
  }
  for (const {k} of p.plan) assert.ok(Number.isInteger(k) && k > 0);
});

test('planInv: total is the gross sales minus fees', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Erwartungen bei flachen Märkten (Tiefe 1)
  app.ui.inv = {pb: 'base', wh: {Fabrik: true, Raffinerie: true, 'Schmelze an Bord': true, Labor: true}};
  app.state.inv = {Silikatgestein: 600, 'Eisen-Nickel-Erz': 400, 'Kohlenstoff-Erz': 200};
  const p = app.planInv();
  const sold = p.sells.reduce((s, x) => s + (x.rev || 0), 0);
  assert.ok(Math.abs(p.gross - sold) < 1e-6);
  assert.ok(Math.abs(p.total - (p.gross - p.fees)) < 1e-6);
});

test('planInv: infinite time value or depth 0 = sell everything; stages go from simple processing to end products', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Erwartungen bei flachen Märkten (Tiefe 1)
  app.ui.inv = {pb: 'sell', wh: {Fabrik: true, Raffinerie: true, 'Schmelze an Bord': true, Labor: true}};
  app.state.inv = {Eisen: 3000, Nickel: 800, Silizium: 1200, Aluminium: 300, Kohlenstoff: 400};
  const none = app.planInv(Infinity), max = app.planInv(0);
  assert.equal(none.plan.length, 0);
  assert.equal(none.time, 0);
  assert.ok(Math.abs(none.total - none.base) < 1e-6);
  assert.ok(max.total >= none.total);
  assert.equal(app.planInv(0, 0).plan.length, 0);
  const one = app.planInv(0, 1);
  for (const p of one.plan) assert.ok(p.r.ing.every(i => app.state.inv[i.good] > 0), 'depth 1 uses only inventory goods');
  const os = app.invOptions();
  assert.ok(os.length >= 2 && os.length <= 6);
  assert.equal(os[0].plan.length, 0);
  for (let i = 1; i < os.length; i++) {
    assert.ok(os[i].depth > os[i - 1].depth, 'deeper processing');
    assert.ok(os[i].planDepth <= os[i].depth);
    assert.ok(os[i].time > os[i - 1].time, 'more time');
    assert.ok(os[i].total > os[i - 1].total, 'more profit');
  }
  const last = os[os.length - 1];
  assert.ok(Math.abs(last.full - max.total) <= Math.max(1, max.total * 0.01), "untrimmed last stage = maximum");
  assert.ok(last.total <= last.full + 1e-6 && last.total >= last.full - (last.full - last.base) * 0.1, "trimming costs little");
});

test('simPlan: factory and refinery run in parallel with 3 slots each, precursors first', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Erwartungen bei flachen Märkten (Tiefe 1)
  const R = (where, secs, ing, out) => ({where, secs, ing, outs: [{good: out, qty: 1}]});
  const a = R('Fabrik', 10, [{good: 'Eisen', qty: 1}], 'Träger'), b = R('Raffinerie', 10, [{good: 'Nickel', qty: 1}], 'Kohlenstoff');
  /* 6 Durchgänge je Anlage, 3 Plätze: 2 Runden à 10 s, beide Anlagen gleichzeitig */
  let s = app.simPlan([{r: a, k: 6}, {r: b, k: 6}], {Eisen: 6, Nickel: 6});
  assert.equal(s.time, 20);
  app.state.settings.slots = {Fabrik: 1};
  s = app.simPlan([{r: a, k: 6}, {r: b, k: 6}], {Eisen: 6, Nickel: 6});
  assert.equal(s.time, 60);
  /* Kette: Raffinerie liefert, Fabrik wartet auf das Vorprodukt */
  app.state.settings.slots = {};
  const c = R('Fabrik', 5, [{good: 'Kohlenstoff', qty: 1}], 'Düsen');
  s = app.simPlan([{r: b, k: 3}, {r: c, k: 3}], {Nickel: 3});
  assert.equal(s.time, 15);
  const p = app.planInv(0);
  assert.ok(p.seq >= p.time);
});

test('trimPlan drops steps that add almost nothing and reports what each step brings', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Erwartungen bei flachen Märkten (Tiefe 1)
  app.ui.inv = {pb: 'sell', wh: {Fabrik: true, Raffinerie: true, 'Schmelze an Bord': true, Labor: true}, min: 1};
  app.state.inv = {Eisen: 2000, Nickel: 400, Aluminium: 700, Silizium: 50, Kohlenstoff: 1500};
  const os = app.invOptions(), one = os[1];
  assert.ok(one.dropped.length >= 1, 'something tiny was dropped');
  const thr = (one.total - one.base) * 0.01;
  for (const p of one.plan) assert.ok(one.gain.get(p.r) >= thr - 1e-6, 'every remaining step brings at least 1 %');
  app.ui.inv.min = 0;
  const all = app.invOptions()[1];
  assert.equal(all.dropped.length, 0);
  assert.ok(all.total >= one.total - 1e-6);
});

test('visitPlan: every pass started once, precursors before users, at least the time away between visits', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Erwartungen bei flachen Märkten (Tiefe 1)
  app.ui.inv = {pb: 'sell', wh: {Fabrik: true, Raffinerie: true, 'Schmelze an Bord': true, Labor: true}, min: 1};
  app.state.inv = {Eisen: 2000, Nickel: 400, Aluminium: 700, Silizium: 50, Kohlenstoff: 1500};
  const os = app.invOptions(), P = os[os.length - 1], steps = app.planFlow(P);
  for (const Q of [1, 99]) {
    const vs = app.visitPlan(P, steps, 2700, Q), started = new Map();
    vs.forEach((v, n) => { if (n) assert.ok(v.t - vs[n - 1].t >= 2700 - 1e-6); v.starts.forEach(x => started.set(x.s, (started.get(x.s) || 0) + x.k)); });
    for (const s of steps) assert.equal(started.get(s), s.k, 'all passes of #' + s.n);
    const first = new Map(); vs.forEach((v, n) => v.starts.forEach(x => { if (!first.has(x.s)) first.set(x.s, n); }));
    for (const s of steps) for (const f of s.from) if (f.src) assert.ok(first.get(f.src) < first.get(s), 'producer first');
    if (Q === 99) assert.ok(steps.filter(s => s.ph === 1).every(s => first.get(s) === 0), 'with a queue all of phase 1 starts at once');
  }
});

test('topProducts: each product alone, sorted by Cr per hour, at most 10, all profitable', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Erwartungen bei flachen Märkten (Tiefe 1)
  app.ui.inv = {pb: 'sell', wh: {Fabrik: true, Raffinerie: true, 'Schmelze an Bord': true, Labor: true}, min: 1};
  app.state.inv = {Eisen: 2500, Nickel: 300, Aluminium: 23, Silizium: 40, Kohlenstoff: 1500};
  const top = app.topProducts();
  assert.ok(top.length > 1);
  for (let i = 1; i < top.length; i++) assert.ok(top[i - 1].ph >= top[i].ph);
  for (const x of top) { assert.ok(x.gain > 0); assert.ok(x.r.ing.every(i => i.qty * x.k <= app.state.inv[i.good])); }
  assert.ok(top.some(x => x.r.out === 'Frachtcontainer S'), 'container S still listed with little aluminium');
});

test('goal minimum Cr/h: fewer, faster steps, still sells everything, profit never above the maximum', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Erwartungen bei flachen Märkten (Tiefe 1)
  app.ui.inv = {pb: 'sell', wh: {Fabrik: true, Raffinerie: true, 'Schmelze an Bord': true, Labor: true}, min: 1};
  app.state.inv = {Eisen: 2000, Nickel: 400, Aluminium: 700, Silizium: 50, Kohlenstoff: 1500};
  const max = app.invOptions(); const a = max[1];
  app.state.settings.minPh = 100000;
  const fast = app.invOptions(); const b = fast[1];
  assert.ok(b.total <= a.full + 1e-6);
  assert.ok(b.seq < a.seq, 'less facility time');
  assert.ok((b.total - b.base) / b.seq > (a.total - a.base) / a.seq, 'more Cr per facility hour');
});
