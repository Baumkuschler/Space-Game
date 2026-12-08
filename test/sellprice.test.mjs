import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

const app = load();
const WH = {Fabrik: true, Raffinerie: true, 'Schmelze an Bord': true, Labor: true};
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test('every good with a wiki base price has a wiki minimum below it (except fixed prices)', () => {
  for (const [g, b] of Object.entries(app.REF)) {
    if (g === 'Sprungtank, gefüllt') { assert.equal(app.MINP[g], undefined); continue; }
    assert.ok(app.MINP[g] > 0 && app.MINP[g] < b, g);
  }
});

test('without entries the sell price is the default share of the base price; buy stays at base', () => {
  app.state = app.defaults();
  assert.equal(app.sellPct().src, 'Annahme');
  close(app.price('Eisen', 'tau', 'sell'), app.REF.Eisen * 0.85);
  assert.equal(app.price('Eisen', 'tau', 'buy'), app.REF.Eisen);
  app.state.prices['Eisen|tau'] = {sell: 150, buy: 200, ts: Date.now()};
  assert.equal(app.price('Eisen', 'tau', 'sell'), 150);
});

test('sell share is learned from entered sell prices (median) and can be overridden', () => {
  app.state = app.defaults();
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

test('sellRev: price falls from start to the wiki minimum at market depth, then the market stops buying', () => {
  app.state = app.defaults();
  const g = 'Eisen', p0 = 160, D = app.depth(g);
  close(D, Math.max(20, 250000 / app.REF[g]));
  const one = app.sellRev(g, p0, 1);
  assert.ok(one.avg < p0 && one.avg > p0 * 0.99);
  const full = app.sellRev(g, p0, D);
  close(full.last, app.MINP[g]);
  const over = app.sellRev(g, p0, D * 2);
  close(over.sold, D); close(over.rev, full.rev);
  // concave: second half earns less than the first
  const half = app.sellRev(g, p0, D / 2).rev;
  assert.ok(full.rev - half < half);
  app.state.settings.qtyOff = true;
  close(app.sellRev(g, p0, 1000).rev, p0 * 1000);
});

test('calibDepth inverts the average price shown in the game', () => {
  app.state = app.defaults();
  const g = 'Nickel', p0 = 330;
  app.state.depth = {[g]: 1234};
  const avg = app.sellRev(g, p0, 500).avg;
  close(app.calibDepth(g, p0, 500, avg), 1234, 1e-4);
  assert.equal(app.calibDepth(g, p0, 500, p0), Infinity);
});

test('planInv sells with quantity discount and respects market depth', () => {
  app.state = app.defaults();
  app.ui.inv = {pb: 'sell', wh: {Fabrik: false, Raffinerie: false, 'Schmelze an Bord': false, Labor: false}};
  const D = app.depth('Eisen');
  app.state.inv = {Eisen: Math.round(D * 1.5)};
  const p = app.planInv(), x = p.sells.find(s => s.g === 'Eisen');
  assert.ok(x.left > 0, 'part stays unsold once the market is full');
  close(x.rev, app.sellRev('Eisen', app.sellEst('Eisen'), x.q).rev);
  close(p.gross, p.base);
});

test('planInv with recipes stays consistent with discounted selling', () => {
  app.state = app.defaults();
  app.ui.inv = {pb: 'sell', wh: WH};
  app.state.inv = {Silikatgestein: 6000, 'Eisen-Nickel-Erz': 4000, 'Kohlenstoff-Erz': 2000};
  const p = app.planInv();
  assert.ok(!p.error);
  for (const [g, used] of Object.entries(p.cons)) assert.ok(used <= (app.state.inv[g] || 0) + (p.prod[g] || 0) + 1e-9, g);
  close(p.gross, p.sells.reduce((s, x) => s + (x.rev || 0), 0));
  assert.ok(p.total >= p.base * 0.99, `processing should not lose money: ${p.total} vs ${p.base}`);
});

test('trade route profit per load uses the discounted average sell price', () => {
  app.state = app.defaults();
  const now = Date.now();
  app.state.prices['Eisen|tau'] = {buy: 100, ts: now};
  app.state.prices['Eisen|pro'] = {sell: 180, ts: now};
  app.state.settings.cargo = 150;
  const r = app.tradeRows().find(x => x.g.id === 'Eisen' && x.a.id === 'tau' && x.b.id === 'pro');
  const units = Math.floor(150 / r.g.vol);
  close(r.load, app.sellRev('Eisen', 180, units).rev - 100 * units);
  assert.ok(r.load < (180 - 100) * units);
});
