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
  const x = app.recRows('step').find(r => r.g.name === 'Kabelbaum S II');
  // 30 Eisen je Stück, Eisen-Lager angenommen 40 → höchstens 1 Stück je Markt
  assert.equal(x.qty, 1);
  assert.match(x.why, /Eisen im Markt aus/);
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
