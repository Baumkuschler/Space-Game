import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

const app = load();

test('game data: markup per station applies to estimated prices only', () => {
  app.state = app.defaults();
  assert.equal(app.mk('Eisen', 'tau'), 1);
  assert.equal(app.mk('Eisen', 'epseri'), 1.828);
  assert.ok(Math.abs(app.price('Eisen', 'epseri', 'sell') - app.sellEst('Eisen') * 1.828) < 0.01);
  app.state.prices['Eisen|epseri'] = {sell: 200, ts: Date.now()};
  assert.equal(app.price('Eisen', 'epseri', 'sell'), 200);
});

test('game data: stations do not sell goods they only buy (no estimated buy price)', () => {
  app.state = app.defaults();
  assert.equal(app.price('Deuterium', 'tau', 'buy'), null);
  assert.ok(app.price('Deuterium', 'tau', 'sell') > 0);
  assert.ok(app.price('Deuterium', 'eri40', 'buy') > 0);
  app.state.prices['Deuterium|tau'] = {buy: 3000, ts: Date.now()};
  assert.equal(app.price('Deuterium', 'tau', 'buy'), 3000);
});

test('game data: trade finds the Eisen route into epsilon Eridani', () => {
  app.state = app.defaults();
  const r = app.tradeRows().find(x => x.g.id === 'Eisen' && x.a.id === 'tau' && x.b.id === 'epseri');
  assert.ok(r && r.m > 0 && r.load > 0);
  assert.ok(!app.tradeRows().some(x => x.g.id === 'Deuterium' && x.a.id === 'tau'));
});

test('game data: catalog stocks fill unmeasured goods, max stock only with catalog normal stock', () => {
  app.state = app.defaults();
  assert.equal(app.nstock('Läufe'), 30); assert.equal(app.hstock('Läufe'), 200);
  assert.equal(app.hstock('Spulen'), 300);         // Normalbestand 40 gemessen = Katalog
  assert.equal(app.hstock('Eisen'), null);         // Levante 1.800 ≠ Katalog 300
  assert.equal(app.depth('Spulen'), 260);
});

test('game data: new recipes for Sprungantrieb I and Märzbach', () => {
  app.state = app.defaults();
  const j = app.state.recipes.find(r => r.out === 'Sprungantrieb I');
  assert.equal(j.secs, 600); assert.equal(j.fee, 38500); assert.equal(j.where, 'Fabrik');
  const m = app.state.recipes.find(r => r.out === 'Märzbach');
  assert.equal(m.where, 'Werft'); assert.equal(m.sys, 'Procyon');
  assert.equal(app.JUMPS.tau.pro, 2); assert.equal(app.JUMPS.eri40.epseri, 1);
  assert.equal(app.SYSINFO.eri40.warpRep, 100);
});
