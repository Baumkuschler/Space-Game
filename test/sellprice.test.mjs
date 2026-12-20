import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

const app = load();
const WH = {Fabrik: true, Raffinerie: true, 'Schmelze an Bord': true, Labor: true};
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test('every good with a wiki base price has a wiki minimum below it (except fixed prices)', () => {
  for (const [g, b] of Object.entries(app.REF)) {
    if (app.FIXED.has(g)) { assert.equal(app.MINP[g], undefined); continue; }   // Festpreis (Sprungtank gefüllt, Frachtdaten, Funkelstern)
    assert.ok(app.MINP[g] > 0 && app.MINP[g] < b, g);
  }
});

test('without entries the sell price is 85 % and the buy price 115 % of the base price', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messkurven bei Tiefe 1
  assert.equal(app.sellPct().src, 'Annahme');
  close(app.price('Eisen', 'tau', 'sell'), app.REF.Eisen * 0.85);
  close(app.price('Eisen', 'tau', 'buy'), app.REF.Eisen * 1.15);
  app.state.prices['Eisen|tau'] = {sell: 150, buy: 200, ts: Date.now()};
  assert.equal(app.price('Eisen', 'tau', 'sell'), 150);
});

test('sell share is learned from entered sell prices (median) and can be overridden', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messkurven bei Tiefe 1
  const now = Date.now();
  app.state.prices['Eisen|tau'] = {sell: app.REF.Eisen * 0.7, ts: now};
  app.state.prices['Nickel|tau'] = {sell: app.REF.Nickel * 0.8, ts: now};
  app.state.prices['Silizium|tau'] = {sell: app.REF.Silizium * 0.9, ts: now};
  app.save();
  const s = app.sellPct();
  assert.equal(s.src, 'gelernt'); assert.equal(s.n, 3); close(s.pct, 80);
  close(app.sellEst('Aluminium'), app.REF.Aluminium * 0.8);
  app.state.settings.sellPct = 95;
  close(app.sellEst('Aluminium'), app.REF.Aluminium * 0.95);
});

test('sellRev follows the in-game stock curve: price × √(a ÷ (a + k)) down to the wiki minimum', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messkurven bei Tiefe 1
  // Läufe, Station Mistral: Normalbestand 30, Startpreis 1.258 Cr, im Spiel gemessen
  const g = 'Läufe', p0 = 1258;
  assert.equal(app.nstock(g), 30);
  const seen = [[1, 1258], [11, 1102], [21, 992], [31, 910]];           // Bestand 30/40/50/60 → Preis des nächsten Stücks
  for (const [n, p] of seen) assert.ok(Math.abs(app.sellRev(g, p0, n).last - p) <= 1, `${n}: ${app.sellRev(g, p0, n).last}`);
  // Verkaufsvorschau im Spiel: 170 Stück für 123.197 Cr, 140 Stück ab Bestand 60 für 91.343 Cr
  close(app.sellRev(g, p0, 170).rev, 123197, 0.003);
  close(app.sellRev(g, p0, 170).rev - app.sellRev(g, p0, 30).rev, 91343, 0.003);
  // Markt nimmt bis zum Mindestpreis: im Spiel 170 Stück (Lager 30 → 200)
  const D = app.depth(g, p0);
  assert.ok(Math.abs(D - 170) < 2, String(D));
  close(app.sellRev(g, p0, D).last, app.MINP[g], 0.02);   // Höchstbestand 200 erreicht knapp vor dem Mindestpreis (40 % × 85 %)
  const over = app.sellRev(g, p0, D * 2);
  close(over.sold, D); close(over.rev, app.sellRev(g, p0, D).rev);
  app.state.settings.qtyOff = true;
  close(app.sellRev(g, p0, 1000).rev, p0 * 1000);
});

test('other in-game sell previews are reproduced; market cap from the wiki minimum is within 15 %', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messkurven bei Tiefe 1
  close(app.sellRev('Kabelbaum S I', 935, 25).rev, 15652, 0.003);
  close(app.sellRev('Spulen', 722, 222).rev, 92226, 0.003);
  close(app.sellRev('Schaltkreise', 675, 200).rev, 675 * 200 * 0.6, 0.15);   // plausibility only
  // Höchstmenge im Spiel (Lager voll): Leiterkabel 340, Schaltkreise 260, Kabelbaum S I 25
  for (const [g, p0, max] of [['Leiterkabel', 314, 340], ['Schaltkreise', 675, 260], ['Kabelbaum S I', 935, 25]]) {
    const D = app.depth(g, p0);
    assert.ok(D <= max + 1 && D >= max * 0.85, `${g}: ${D} vs ${max}`);
  }
});

test('sellBatch: portion size for an accepted loss on the last unit', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messkurven bei Tiefe 1
  const g = 'Läufe', p0 = 1258;   // a = 33
  const b10 = app.sellBatch(g, p0, 0.1);
  assert.equal(b10.n, 8);          // 33 × (1/0,81 − 1) = 7,7 → Stück 0 … 7
  assert.ok(b10.last >= p0 * 0.9 - 1e-9);
  assert.ok(app.sellRev(g, p0, b10.n + 1).last < p0 * 0.9);
  const all = app.sellBatch(g, p0, 1);
  close(all.n, app.depth(g, p0));
  assert.equal(app.sellBatch(g, p0, 0).n, 1);
});

test('calibStock inverts the average price shown in the game; own entry wins', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messkurven bei Tiefe 1
  const g = 'Nickel', p0 = 330;
  app.state.nstock = {[g]: 77};
  assert.equal(app.nstock(g), 77);
  const avg = app.sellRev(g, p0, 100).avg;
  close(app.calibStock(g, p0, 100, avg), 77, 1e-4);
  assert.equal(app.calibStock(g, p0, 100, p0), Infinity);
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messkurven bei Tiefe 1
  assert.equal(app.nstock('Nickel'), 1200);     // Spieldaten 0.7.2: Kernware 100 × Tiefe 12 (Markttiefe hier 1)
  assert.equal(app.nstock('Protein'), 30);      // nicht gemessen: Spieldaten (CAT_STOCK)
  assert.equal(app.nstock('Gibtsnicht'), 40);   // ohne Daten: Standard
  app.state.settings.nstockDef = 100;
  assert.equal(app.nstock('Gibtsnicht'), 100);
  assert.equal(app.nstock('Protein'), 30);
  assert.equal(app.nstock('Nickel'), 1200);
  assert.equal(app.nstock('Läufe'), 30);
});

test('planInv sells with quantity discount and respects market depth', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messkurven bei Tiefe 1
  app.ui.inv = {pb: 'sell', wh: {Fabrik: false, Raffinerie: false, 'Schmelze an Bord': false, Labor: false}};
  const D = app.depth('Eisen');
  app.state.inv = {Eisen: Math.round(D * 1.5)};
  const p = app.planInv(), x = p.sells.find(s => s.g === 'Eisen');
  assert.ok(x.left > 0, 'part stays unsold once the market is full');
  close(x.rev, app.sellRev('Eisen', app.sellEst('Eisen'), x.q).rev);
  close(p.gross, p.base);
});

test('planInv with recipes stays consistent with discounted selling', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messkurven bei Tiefe 1
  app.ui.inv = {pb: 'sell', wh: WH};
  app.state.inv = {Silikatgestein: 6000, 'Eisen-Nickel-Erz': 4000, 'Kohlenstoff-Erz': 2000};
  const p = app.planInv();
  assert.ok(!p.error);
  for (const [g, used] of Object.entries(p.cons)) assert.ok(used <= (app.state.inv[g] || 0) + (p.prod[g] || 0) + 1e-9, g);
  close(p.gross, p.sells.reduce((s, x) => s + (x.rev || 0), 0));
  assert.ok(p.total >= p.base * 0.99, `processing should not lose money: ${p.total} vs ${p.base}`);
});

test('trade route: best quantity and largest profitable quantity follow the market formula on both sides', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;   // Staffel-1-Messkurven bei Tiefe 1
  const now = Date.now();
  app.state.prices['Eisen|tau'] = {buy: 100, ts: now};
  app.state.prices['Eisen|eri40'] = {sell: 180, ts: now};   // 40 Eridani B: Eisen ohne eigenen Markt (Lager wie tau Ceti)
  app.state.settings.cargo = 150;
  const r = app.tradeRows().find(x => x.g.id === 'Eisen' && x.a.id === 'tau' && x.b.id === 'eri40');
  const cap = Math.floor(150 / r.g.vol), N = app.nstock('Eisen'), a = N + 3;
  /* unabhängig nachrechnen: Stück für Stück */
  let P = 0, best = 0, bestP = 0, max = 0;
  const D = app.depth('Eisen', 180);
  for (let k = 0; k < Math.min(cap, N, Math.floor(D)); k++) {
    P += 180 * Math.sqrt(a / (a + k)) - 100 * Math.sqrt(a / (a - k));
    if (P > bestP) { bestP = P; best = k + 1; }
    if (P >= 0) max = k + 1;
  }
  assert.equal(r.units, best);
  close(r.gross, bestP);
  close(r.load, bestP - app.jumpCost());   // 1 Sprung tau → 40 Eridani B
  assert.equal(r.max, max);
  assert.ok(r.max >= r.units && r.units > 0 && r.units <= N);
  /* Mengenabschlag aus: alles einladen, linear */
  app.state.settings.qtyOff = true;
  const r2 = app.tradeRows().find(x => x.g.id === 'Eisen' && x.a.id === 'tau' && x.b.id === 'eri40');
  assert.equal(r2.units, cap);
  close(r2.gross, 80 * cap);
});
