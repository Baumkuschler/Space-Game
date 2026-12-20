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
  app.state.settings.cargo = 7500;
  const r = app.tradeRows().find(x => x.g.id === 'Eisen' && x.a.id === 'tau' && x.b.id === 'epseri');
  assert.ok(r && r.m > 0 && r.gross > 0 && r.load > 0);
  assert.equal(r.j, 4); assert.ok(Math.abs(r.load - (r.gross - 4 * app.jumpCost())) < 1e-6);   // 4 Sprünge abgezogen
  assert.ok(!app.tradeRows().some(x => x.g.id === 'Deuterium' && x.a.id === 'tau'));
});

test('game data: catalog stocks fill unmeasured goods, max stock only with catalog normal stock', () => {
  app.state = app.defaults(); app.state.settings.depthF = 1;
  assert.equal(app.nstock('Läufe'), 30); assert.equal(app.hstock('Läufe'), 200);
  assert.equal(app.hstock('Spulen'), 300);         // Normalbestand 40 gemessen = Katalog
  assert.equal(app.depth('Spulen'), 260);
  delete app.state.settings.depthF;
  // Kernware: Katalog 300/2.000 × Tiefe 12 (Staffel 2) × gemessene Markttiefe 67,7 (Eisen im Spiel 245.426)
  assert.ok(Math.abs(app.nstock('Eisen') - 3600 * 67.7) < 1e-6); assert.ok(Math.abs(app.hstock('Eisen') - 24000 * 67.7) < 1e-6);
  assert.ok(Math.abs(app.nstock('Eisen') / 245426 - 1) < 0.01);
  assert.ok(Math.abs(app.nstock('Eisen-Nickel-Erz') / 809562 - 1) < 0.01);   // im Spiel 809.562
});

test('in-game check 18.12. (tau Ceti): Meteoriteneisen bei Bestand 0 = Höchstpreis × Aufschlag 35,2 %', () => {
  app.state = app.defaults();
  // Spiel: Bestand 0, Kaufen 15.068, Verkaufen 11.136; Grundpreis 3.500, Ursprung 1 Sprung entfernt, Zielbestand 20
  const k = 3500 * app.mk('Meteoriteneisen', 'tau') * Math.sqrt((app.nstock('Meteoriteneisen') + 3) / 3);
  assert.ok(Math.abs(k * 0.85 - 11136) < 1.5 && Math.abs(k * 1.15 - 15068) < 1.5, String(k));
  // Eisen bei Bestand 245.426: Kaufen 213, Verkaufen 156 (≈ Grundpreis 185 × 1,15 / 0,85)
  const f = Math.sqrt((app.nstock('Eisen') + 3) / (245426 + 3));
  assert.ok(Math.abs(185 * 1.15 * f - 213) < 1.5 && Math.abs(185 * 0.85 * f - 156) < 1.5);
  // Orderbuch „kauft … bis zu N Stück“ = Höchstbestand − Bestand: EN 809.648 → 4.064.752, Eisen 245.375 → 1.379.425 (exakt bei 67,7)
  assert.equal(Math.round(app.hstock('Eisen-Nickel-Erz') - 809648), 4064752);
  assert.equal(Math.round(app.hstock('Eisen') - 245375), 1379425);
});

test('game data 0.7.2: recipes for Sprungantrieb I and Märzbach', () => {
  app.state = app.defaults();
  const j = app.state.recipes.find(r => r.out === 'Sprungantrieb I');
  assert.equal(j.secs, 600); assert.equal(j.fee, 14900); assert.equal(j.where, 'Fabrik');   // Baugebühr seit 0.7: 14.900
  const m = app.state.recipes.find(r => r.out === 'Märzbach');
  assert.equal(m.where, 'Werft'); assert.equal(m.sys, 'Procyon');
  assert.equal(app.JUMPS.tau.pro, 2); assert.equal(app.JUMPS.eri40.epseri, 3);   // neue Sprungtor-Karte 0.7
  assert.equal(app.SYSINFO.eri40.warpRep, 110);
});

test('game data 0.7.3: nine systems, market depth grows with pilots for mass goods only', () => {
  app.state = app.defaults();
  assert.equal(app.STATIONS.length, 9); assert.ok(app.state.stations.some(s => s.id === 'sir'));
  assert.equal(app.GAME_VER, '0.7.3-alpha');
  assert.equal(app.depthF(), 67.7);   // gemessen 18.12.
  app.state.settings.pilots = 50;
  const f = (50 / 5) ** 0.9;
  assert.ok(Math.abs(app.depthF() - f) < 1e-9);
  assert.ok(Math.abs(app.nstock('Eisen') - 3600 * f) < 1e-6);   // Massenware wächst
  assert.equal(app.nstock('Läufe'), 30 * f > 30 && app.DEPTH_SCALE.has('Läufe') ? 30 * f : 30);
  assert.equal(app.nstock('Weasel'), app.CAT_STOCK.Weasel[0]);  // Schiffe wachsen nicht
  app.state.settings.depthF = 2; assert.equal(app.depthF(), 2);
  delete app.state.settings.pilots; delete app.state.settings.depthF;
  assert.equal(app.REF['Sprungantrieb I'], 113043); assert.equal(app.REF['Märzbach'], 9300000);
  assert.ok(app.FIXED.has('Funkelstern') && app.depth('Funkelstern') === Infinity);
});
