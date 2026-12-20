import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

const app = load();
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test('inventory value: estimated sell price with quantity drop, same at stations without markup', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messungen bei Tiefe 1
  const V = app.valueInv({Eisen: 100, Nickel: 50});
  assert.equal(V.items.length, 2);
  const want = app.sellRev('Eisen', app.sellEst('Eisen'), 100).rev + app.sellRev('Nickel', app.sellEst('Nickel'), 50).rev;
  for (const s of V.stations.filter(s => s.id === 'tau' || s.id === 'eri40')) { close(s.total, want); close(s.est, want); }
  /* epsilon Eridani zahlt laut Spieldaten +82,8 % auf Eisen und Nickel und hat für beide ein eigenes Lager (MSTOCK) */
  const eps = V.stations.find(s => s.id === 'epseri');
  close(eps.total, app.sellRev('Eisen', app.sellEst('Eisen') * 1.828, 100, 'epseri').rev + app.sellRev('Nickel', app.sellEst('Nickel') * 1.828, 50, 'epseri').rev, 1e-3);
  assert.ok(V.mix >= want - 1e-6);
  assert.ok(V.items.every(x => Object.values(x.per).every(p => p.est)));
});

test('inventory value: own sell price wins, best station and per-item mix', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messungen bei Tiefe 1
  const now = Date.now(), [a, b] = app.state.stations.map(s => s.id);
  app.state.prices['Eisen|' + a] = {sell: app.REF.Eisen * 2, ts: now};
  app.state.prices['Nickel|' + b] = {sell: app.REF.Nickel * 2, ts: now};
  const V = app.valueInv({Eisen: 1000, Nickel: 10});
  const eisen = V.items.find(x => x.g === 'Eisen'), nickel = V.items.find(x => x.g === 'Nickel');
  assert.equal(eisen.best, a); assert.equal(eisen.per[a].est, false); assert.equal(eisen.per[b].est, true);
  assert.equal(nickel.best, b);
  assert.equal(V.best.id, a); // Eisen dominates the total
  assert.ok(V.mix >= eisen.per[a].rev + nickel.per[b].rev - 1e-6);
  assert.equal(nickel.split.at[b], 10);
  assert.ok(V.mix >= V.best.total);
  close(eisen.per[a].rev, app.sellRev('Eisen', app.REF.Eisen * 2, 1000).rev);
});

test('inventory value ignores unknown goods and zero quantities', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messungen bei Tiefe 1
  const V = app.valueInv({Gibtsnicht: 5, Eisen: 0});
  assert.equal(V.items.length, 0); assert.equal(V.best, null);
});

test('large amounts are split across stations because each market has its own stock', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messungen bei Tiefe 1
  const V = app.valueInv({Silizium: 600});
  const x = V.items[0];
  assert.ok(Object.keys(x.split.at).length > 1);
  assert.equal(Object.values(x.split.at).reduce((a, b) => a + b, 0), 600);
  assert.ok(x.split.rev > x.bestRev);
});

test('batch plan: portions with recovery earn more than selling all at once', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messungen bei Tiefe 1
  const P = app.batchPlan('Läufe', 1258, 286, 0.1);
  assert.equal(P.n, 8); assert.equal(P.runs, 36);
  assert.ok(P.last >= 1258 * 0.9 - 1e-9);
  assert.ok(P.rev > P.once);
  const A = app.batchPlan('Läufe', 1258, 286, 1);
  assert.ok(A.n >= 168 && A.n <= 171);
  app.state.inv = {'Läufe': 286, Leiterkabel: 1617};
  const html = app.valResults();
  assert.ok(html.includes('Alles in einem System verkaufen') && html.includes('val-loss'));
});

test('sell everything in one system: immediate part stops at the loss limit, rest in portions', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messungen bei Tiefe 1
  app.state.prices['Läufe|tau'] = {sell: 1258, ts: Date.now()};
  const V = app.valueInv({'Läufe': 170});
  const a = app.valAt(V, 'tau', 0.1), r = a.rows[0];
  assert.equal(r.nowN, 8);
  assert.equal(r.rest, 162);
  assert.ok(r.P.last >= 1258 * 0.9 - 1e-9);
  /* alles auf einmal = im Spiel gemessen 170 Läufe = 123.197 Cr */
  assert.ok(Math.abs(r.P.once - 123197) / 123197 < 0.01, String(r.P.once));
  assert.ok(a.batch > a.once && a.now < a.once);
});

test('selling from a market that is not recovered: Alex in-game check (Läufe, stock 40 instead of 30)', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messungen bei Tiefe 1
  /* im Spiel 09.12.2026: 19 Läufe = 19.113 Cr (Ø 1.005), Normalpreis 1.258, Normalbestand 30, Bestand vorher 40 */
  const r = app.sellFrom('Läufe', 1258, 19, 40);
  assert.ok(Math.abs(r.rev - 19113) < 30, String(r.rev));
  /* ohne Bestand = Normalbestand, wie bisher */
  assert.ok(Math.abs(app.sellFrom('Läufe', 1258, 19).rev - app.sellRev('Läufe', 1258, 19).rev) < 1e-9);
  /* Grenze 20 %: ab Bestand 40 sind es weniger Stück als ab Normalbestand */
  assert.ok(app.nowCount('Läufe', 1258, 40, 0.2) < app.nowCount('Läufe', 1258, 30, 0.2));
  app.state.prices['Läufe|tau'] = {sell: 1258, ts: Date.now()};
  app.state.valStock = {'Läufe|tau': 40};
  const a = app.valAt(app.valueInv({'Läufe': 73}), 'tau', 0.2), x = a.rows[0];
  assert.ok(x.nowLast >= 1258 * 0.8 - 1e-6);
  assert.ok(x.nowN + x.rest === 73);
});

test('Alex in-game check Leiterkabel (09.12.2026): 36 sold, 340 = all the market takes, buying 25 and 36', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messungen bei Tiefe 1
  const p0 = app.sellEst('Leiterkabel');
  assert.ok(Math.abs(p0 - 314) < 1);
  const r36 = app.sellRev('Leiterkabel', p0, 36), all = app.sellRev('Leiterkabel', p0, 1616);
  assert.ok(Math.abs(r36.rev - 10065) / 10065 < 0.003, String(r36.rev));
  assert.equal(Math.round(all.sold), 340);
  assert.ok(Math.abs(all.rev - 60531) / 60531 < 0.003, String(all.rev));
  /* Schaltkreise: 25 Stück 15.024 Cr, alles = 260 Stück 96.509 Cr */
  const sp = app.sellEst('Schaltkreise'), s25 = app.sellRev('Schaltkreise', sp, 25), sAll = app.sellRev('Schaltkreise', sp, 672);
  assert.ok(Math.abs(s25.rev - 15024) / 15024 < 0.003);
  assert.equal(Math.round(sAll.sold), 260);
  assert.ok(Math.abs(sAll.rev - 96509) / 96509 < 0.003);
  /* Läufe: 170 Stück (200 − 30), gemessen 123.197 Cr */
  const l = app.sellRev('Läufe', 1258, 500);
  assert.equal(Math.round(l.sold), 170);
  assert.ok(Math.abs(l.rev - 123197) / 123197 < 0.003);
});
