import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

const app = load();
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test('jump cost: filled jump tank plus 10 % jump socket repair (10 Aluminium + 5 Schaltkreise), own value wins', () => {
  app.state = app.defaults();
  const J = app.jumpCostAuto(), bp = g => app.price(g, 'tau', 'buy');
  close(J.tank, 16417 * 1.15, 1e-3);
  close(J.v, bp('Sprungtank, gefüllt') + 10 * bp('Aluminium') + 5 * bp('Schaltkreise'));
  assert.ok(J.v > 25000 && J.v < 27500);
  app.state.settings.jumpCost = 0; assert.equal(app.jumpCost(), 0);
});

test('market stocks per station: Eisen in epsilon Eridani and Procyon have their own market, tau keeps the deep one', () => {
  app.state = app.defaults();
  assert.equal(app.nstock('Eisen', 'epseri'), 10140); assert.equal(app.hstock('Eisen', 'epseri'), 28740);
  assert.equal(app.nstock('Eisen', 'pro'), 6070);
  assert.ok(app.nstock('Eisen', 'tau') > 200000);       // Tiefe 67,7
  assert.equal(app.nstock('Stilles Auge', 'tau'), 3);  // Kessler, nicht das Herkunftslager
  assert.equal(app.nstock('Stilles Auge', 'epseri'), 10);
});

test('round trips: tau ↔ epsilon Eridani pays with metal out and Xeno goods back', () => {
  app.state = app.defaults(); app.state.settings.cargo = 7500;
  const R = app.roundTrips(app.tradeRows()).find(r => [r.a.id, r.b.id].sort().join() === 'epseri,tau');
  assert.ok(R); assert.equal(R.j, 4);
  close(R.jc, 8 * app.jumpCost());
  const names = L => L.pick.map(r => r.g.id);
  const out = R.a.id === 'tau' ? R.hin : R.back, back = R.a.id === 'tau' ? R.back : R.hin;
  assert.ok(names(out).includes('Eisen')); assert.ok(names(back).includes('Xeno-Datenkern'));
  assert.ok(R.net > 0); close(R.net, R.hin.sum + R.back.sum - R.jc);
  assert.ok(R.hin.used <= 7500 && R.back.used <= 7500);
});

test('market orders: fees 1 % placement (min 10 Cr) and 2 % tax for whoever gives the goods', () => {
  app.state = app.defaults();
  const s0 = app.price('Eisen', 'tau', 'sell'), b0 = app.price('Eisen', 'tau', 'buy');
  /* jemand sucht 100 Eisen zu 200 Cr: ich bekomme 98 % */
  let R = app.ordCalc({k: 'sucht', st: 'tau', g: 'Eisen', p: 200, q: 100});
  close(R.get, 20000 * 0.98);
  assert.ok(!R.opts.some(x => x.l.startsWith('Ware hast du schon')));   // Spielerhandel: kein Händler-Ankaufspreis
  const buy = R.opts.find(x => x.l.startsWith('Beim Händler hier kaufen'));
  close(buy.v, Math.round(19600 - app.buyCost('Eisen', b0, 100, 'tau')), 1e-3);
  assert.ok(buy.v < 0);   // 200 × 0,98 < 212,75 Kaufpreis
  assert.ok(R.band.lo <= b0 / 0.98 + 1e-3);   // ab hier lohnt sich die günstigste Beschaffung
  /* jemand bietet 10 Stück an: Käufer zahlt keine Gebühr */
  R = app.ordCalc({k: 'bietet', st: 'tau', g: 'Eisen', p: 150, q: 10});
  assert.equal(R.cost, 0); assert.equal(R.pay, 1500);
  assert.ok(R.opts.find(x => x.save).v > 0);
  /* eigener Verkaufsauftrag: 3 % weg, Maklergebühr mindestens 10 Cr */
  R = app.ordCalc({k: 'verk', st: 'tau', g: 'Eisen', p: 200, q: 1000});
  close(R.get, 200000 * 0.97);
  R = app.ordCalc({k: 'kauf', st: 'tau', g: 'Eisen', p: 5, q: 10});
  assert.equal(R.pay, 60);   // 50 Cr + Mindestgebühr 10 Cr
  assert.ok(R.band.lo < R.band.hi);
});

test('round trips: start capital caps the purchases per direction', () => {
  app.state = app.defaults(); app.state.settings.cargo = 7500; app.state.settings.capital = 1500000;
  const R = app.roundTrips(app.tradeRows()).find(r => [r.a.id, r.b.id].sort().join() === 'epseri,tau');
  assert.ok(R.hin.cost <= 1500000 + 1e-6 && R.back.cost <= 1500000 + 1e-6);
  assert.ok(R.hin.cost > 1000000 || R.back.cost > 1000000);
});

test('ships as goods: packed volume and mass, a buy order for a GX3 in tau is served from a system that sells it', () => {
  app.state = app.defaults();
  assert.equal(app.CAT_VOL.GX3, 10000); assert.equal(app.CAT_MASS.GX3, 3000000);
  assert.equal(app.CAT_VOL.Armadillo, 3500); assert.equal(app.CAT_MASS.Armadillo, 1050000);
  const R = app.ordCalc({k: 'sucht', st: 'tau', g: 'GX3', p: 2000000, q: 1});
  assert.equal(R.b0, null);   // tau verkauft den GX3 nicht
  const o = R.opts.find(x => x.l.includes('kaufen und herbringen'));
  assert.ok(o && o.l.includes('40 Eridani B'));
  const c = app.buyCost('GX3', app.price('GX3', 'eri40', 'buy'), 1, 'eri40');
  assert.ok(Math.abs(o.v - Math.round(2000000 * 0.98 - c - 2 * app.jumpCost())) <= 1);
});

test('PvP switch: epsilon Eridani and Luytens Stern drop out of routes, round trips, orders and selling', () => {
  app.state = app.defaults(); app.state.settings.cargo = 7500;
  const pvp = r => ['epseri', 'luy'].includes(r.a.id) || ['epseri', 'luy'].includes(r.b.id);
  assert.ok(app.tradeRows().some(pvp));
  app.state.settings.noPvp = true;
  assert.ok(!app.tradeRows().some(pvp));
  assert.ok(!app.roundTrips(app.tradeRows()).some(pvp));
  assert.equal(app.jumps('tau', 'pro'), 2);
  assert.equal(app.jumps('tau', 'epseri'), null);
  const R = app.ordCalc({k: 'bietet', st: 'tau', g: 'Eisen', p: 150, q: 10});
  assert.ok(!R.opts.some(x => x.l.includes('epsilon')));
  assert.ok(!app.valueInv({Eisen: 100}).stations.some(s => s.id === 'epseri'));
  assert.equal(app.best('Eisen', '*', 'sell'), app.price('Eisen', 'pro', 'sell'));   // ohne PvP: Procyon (+35,2 %) statt epsilon Eridani (+82,8 %)
});

test('player offers: processing option and several offers at once', () => {
  app.state = app.defaults();
  const R = app.ordCalc({k: 'bietet', st: 'tau', g: 'Eisen', p: 120, q: 1000});
  const pr = R.opts.find(x => x.l.startsWith('Zu '));
  assert.ok(pr, 'Eisen ist Zutat, also gibt es eine Weiterverarbeitung');
  assert.ok(R.opts.find(x => x.save).v > 0);   // 120 < 212,75
  const L = app.ordParse('Eisen; 120; 1000\nLäufe: 1.300 × 40\nQuatsch; 5\nkaputt');
  assert.equal(L.length, 4);
  assert.deepEqual([L[0].g, L[0].p, L[0].q], ['Eisen', 120, 1000]);
  assert.deepEqual([L[1].g, L[1].p, L[1].q], ['Läufe', 1300, 40]);
  assert.equal(L[2].err, 'Ware unbekannt'); assert.equal(L[3].err, 'nicht erkannt');
});

test('player offers: a real profit (sell, process) wins the verdict over a mere saving', () => {
  app.state = app.defaults();
  const R = app.ordCalc({k: 'bietet', st: 'pro', g: 'Eisen', p: 120, q: 2000});
  const b = app.ordBest(R.opts);
  assert.ok(!b.save && b.v > 0);
  /* lohnt kein Weiterverkauf, bleibt die Ersparnis die beste Möglichkeit */
  assert.ok(app.ordBest([{l: 'a', v: 28, save: true}, {l: 'b', v: -500}]).save);
  assert.equal(app.ordBest([{l: 'a', v: 900, save: true}, {l: 'b', v: 10}]).l, 'b');
});

test('market orders with players: only purchase, jumps or production count, never the trader sell price (Helium-3)', () => {
  app.state = app.defaults(); app.state.settings.cargo = 7500;
  const R = app.ordCalc({k: 'sucht', st: 'tau', g: 'Helium-3', p: 1900, q: 5000});
  assert.ok(!R.opts.some(x => /Händler hier kaufen|Ware hast du schon/.test(x.l)));   // tau verkauft kein Helium-3
  const buy = R.opts.find(x => x.l.startsWith('In Procyon kaufen'));
  assert.ok(buy && buy.v < 0);                                   // 2.875 Cr Einkauf > 1.862 Cr nach Steuer
  const ref = R.opts.find(x => x.l.startsWith('Rohstoff kaufen und raffinieren'));
  assert.ok(ref && /8× Hin- und Rückflug/.test(ref.note));       // 60.000 m³ Erz bei 7.500 m³
  const own = R.opts.find(x => x.l.startsWith('Selbst abbauen'));
  assert.ok(own && own.v > 0);
  assert.ok(R.band.lo > 1900);                                   // mit gekauften Rohstoffen lohnt erst ein höherer Preis
  const V = app.ordCalc({k: 'verk', st: 'tau', g: 'Läufe', p: 2000, q: 40});
  assert.ok(V.opts.some(x => x.l.startsWith('Selbst herstellen')) && !V.opts.some(x => /an den Händler verkaufen/.test(x.l)));
});

test('trade markets: Helium-3 in tau Ceti only consumes 216 per day above normal stock (game data), routes flag it', () => {
  app.state = app.defaults(); app.state.settings.cargo = 7500;
  assert.deepEqual([...app.MCONS['Helium-3'].tau], [216, 0]);
  assert.equal(app.consDay('Helium-3', 'tau'), 216);
  assert.equal(app.consDay('Eisen', 'tau'), null);
  const r = app.tradeRows().find(x => x.g.id === 'Helium-3' && x.b.id === 'tau');
  assert.ok(r && r.cons === 216);
});
