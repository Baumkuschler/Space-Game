// Herstellen mit Marktformel: lohnende Menge je Marktbesuch, Einkauf mit steigendem Preis, Plätze
import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

test('buyCost: geschlossene Formel trifft die Stücksumme und endet am Lagerbestand', () => {
  const app = load();
  let s = 0; for (let k = 0; k < 20; k++) s += app.buyPrice('Läufe', 1000, k);
  assert.ok(Math.abs(app.buyCost('Läufe', 1000, 20) - s) / s < 0.001);
  assert.equal(app.buyCost('Läufe', 1000, app.nstock('Läufe') + 1), null);
  assert.equal(app.buyCost('Läufe', 1000, 0), 0);
});

test('bestQty: Kabelbaum S II (Normalbestand 2) lohnt nur wenige Stück, nicht 30 pro Stunde', () => {
  const app = load();
  const x = app.recRows('own').find(r => r.g.name === 'Kabelbaum S II');
  assert.ok(x.qty >= 1 && x.qty <= 4, 'Menge ' + x.qty);
  assert.ok(x.tot > 0 && x.tot < 30 * x.profit, 'Gewinn ' + x.tot);
  // das letzte verkaufte Stück bringt noch mehr, als es kostet
  const last = x.sell * Math.sqrt((app.nstock('Kabelbaum S II') + 3) / (app.nstock('Kabelbaum S II') + 3 + x.qty - 1));
  assert.ok(last >= x.cost - 1);
});

test('recRows: Zeit rechnet mit 3 Fabrikplätzen, Gewinn/Std passt zu Menge und Zeit', () => {
  const app = load();
  for (const x of app.recRows('own').filter(r => r.qty > 0 && r.r.where === 'Fabrik').slice(0, 10)) {
    assert.equal(x.slots, 3);
    assert.equal(x.time, Math.ceil(x.qty / app.outPerPass(x.r) / 3) * x.r.secs);
    assert.ok(Math.abs(x.perHour - x.tot * 3600 / x.time) < 1e-6);
  }
});

test('recRows: Einkauf ist durch den Lagerbestand der Zutat begrenzt', () => {
  const app = load();
  app.state.nstock = {Eisen: 40};
  const x = app.recRows('step').find(r => r.g.name === 'Kabelbaum S II');
  // 30 Eisen je Stück, Eisen-Lager 40 → höchstens 1 Stück je Markt
  assert.equal(x.qty, 1);
  assert.match(x.why, /Eisen im Markt aus \(40 auf Lager\)/);
});

test('Ohne Mengenabschlag: Menge nur durch die Obergrenze begrenzt', () => {
  const app = load();
  app.state.settings.qtyOff = true;
  const x = app.recRows('own').find(r => r.g.name === 'Frachtcontainer L');
  assert.equal(x.qty, 1000);
});

test('Altes getrenntes Inventar (Verkaufswert) wird zum gemeinsamen Bestand', () => {
  const app = load();
  const s = app.sanitize({goods: [], stations: [], recipes: [], val: {'Läufe': 5}, inv: {}});
  assert.deepEqual(s.inv, {'Läufe': 5});
  assert.equal(s.val, undefined);
});

test('Normalbestände aus den Spieldaten: Preis bei diesem Bestand = 85 % vom Grundpreis', () => {
  const app = load();
  // Staffel 1 in Levante gemessen: Eisen 1.800, Silikatgestein 16.000; Staffel 2 laut Spieldaten (Kernware × 12 bzw. Katalog)
  assert.ok(Math.abs(app.nstock('Eisen') - 3600 * 67.7) < 1e-6);
  assert.ok(Math.abs(app.nstock('Silikatgestein') - app.CAT_STOCK.Silikatgestein[0] * 67.7) < 1e-6);
  app.state.settings.depthF = 1;   // Staffel-1-Messung bei Tiefe 1
  // Läufe standen in Levante bei 55 Stück (Normalbestand 30): 948 Cr im Spiel
  const p = app.sellEst('Läufe') * Math.sqrt((app.nstock('Läufe') + 3) / (55 + 3));
  assert.ok(Math.abs(p - 948) < 1.5, String(p));
  // Staffel 1: Helium-3 in 40 Eridani B 2.231 Cr bei Bestand 50 (+5 % Aufschlag). Spieldaten 0.7.2: Normalbestand 440,
  // Helium-3 ist Ursprungsware mit +35,2 % je Sprung → in 40 Eridani B 85 % × 2.500 × 1,352
  assert.equal(app.nstock('Helium-3'), 440);
  assert.ok(Math.abs(app.price('Helium-3', 'eri40', 'sell') - 2500 * 0.85 * 1.352) < 1.5);
  // Helium-3-Eis: 133 Cr im Spiel (Staffel 1), Spieldaten gleich
  assert.ok(Math.abs(app.price('Helium-3-Erz', 'eri40', 'sell') - 133) < 1.5);
});
