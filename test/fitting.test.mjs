import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

const app = load();
const H = id => app.hullOf(id);
const fit = (h, o) => ({...app.emptyFit(h), ...o});
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('ship database has all nine ships (0.7.2) with their slot layouts', () => {
  assert.deepEqual([...app.HULLS.map(h => h.id)], ['Matsushima', 'Tyr', 'Maulwurf', 'Argonaut', 'Weasel', 'Moskva', 'GX3', 'Armadillo', 'Märzbach']);
  const w = H('Weasel');
  assert.deepEqual([w.hi, w.mid, w.lo, w.cpu, w.net, w.cargo, w.harness, w.price, w.jump], [3, 3, 3, 114, 185, 250, 'M', 500000, true]);
  for (const h of app.HULLS) assert.equal(h.price, app.REF[h.id], h.id);   // Schiffspreise = Spielkatalog
  assert.equal(H('GX3').hi, 0);
});

test('CPU and Netz add up and over-fitting is flagged as invalid', () => {
  const h = H('Matsushima');
  const f = fit(h, {hi: ['Bergbaulaser I', 'Bergbaulaser I'], mid: [null, null], lo: [null, null]});
  const s = app.fitStats(h, f);
  assert.equal(s.cpu, 10 + 10 + 5 + 2);   // 2 Laser + Antrieb I + Kabelbaum S I
  assert.equal(s.net, 20 + 20 + 10 + 2);
  assert.ok(s.cpu <= h.cpu && s.net <= h.net);
  const g = fit(h, {hi: ['Ionenkanone I', 'Ionenkanone I'], mid: [null, null], lo: [null, null]});
  const t = app.fitStats(h, g);
  assert.equal(t.net, 35 + 35 + 10 + 2);   // 82 > 78
  assert.equal(t.ok, false);
  assert.ok(t.issues.some(([k, m]) => k === 'err' && m.includes('Netz')));
});

test('Kabelbaum load = (Grundlast + laufende Verbraucher) × (1 + Verlust)', () => {
  const h = H('Matsushima');
  const f = fit(h, {hi: ['Bergbaulaser I', null], mid: ['Schmelze an Bord I', null], lo: ['Batterie I', null]});
  let s = app.fitStats(h, f);
  close(s.harLoad, (8 + 90 + 60) * 1.08);
  assert.equal(s.harCap, 175);
  f.off = {hi0: true};                          // Laser aus
  s = app.fitStats(h, f);
  close(s.harLoad, (8 + 60) * 1.08);
  f.harness = 'Kabelbaum S II'; f.off = {};
  s = app.fitStats(h, f);
  close(s.harLoad, (8 + 90 + 60) * 1.05);
  assert.equal(s.harCap, 220);
});

test('Energieverstärker raises Kabelbaum throughput by 25 %', () => {
  const h = H('Weasel');
  const s = app.fitStats(h, fit(h, {lo: ['Energieverstärker', null, null]}));
  close(s.harCap, 260 * 1.25);
});

test('power balance: dynamo only under thrust, solar in both, battery runtime', () => {
  const h = H('Matsushima');
  const f = fit(h, {hi: ['Bergbaulaser I', null], mid: ['Solarzelle I', null], lo: ['Batterie I', null]});
  const s = app.fitStats(h, f);
  assert.equal(s.dynamo, 120);
  assert.equal(s.solar, 120);
  close(s.netT, 120 + 120 - (8 + 90) * 1.08);
  close(s.netS, 120 - (8 + 90) * 1.08);
  assert.equal(s.runS, Infinity);
  /* ohne Solarzelle: 98 kW fehlen im Stand, 3 kWh reichen 3 × 3600 / 98 s */
  const g = fit(h, {hi: ['Bergbaulaser I', null], mid: [null, null], lo: ['Batterie I', null]});
  const t = app.fitStats(h, g);
  close(t.netS, -98 * 1.08);
  close(t.runS, 3 * 3600 / (98 * 1.08));
  assert.ok(t.issues.some(([k, m]) => k === 'warn' && m.includes('BLACKOUT')));
  /* ohne Batterie: sofortiger Blackout gilt als Fehler */
  g.lo = [null, null];
  assert.equal(app.fitStats(h, g).ok, false);
});

test('Weasel dynamo gives 168 kW with Antrieb I, Dynamo-Regler adds 15 %, solar falls with AU^0.45', () => {
  const h = H('Weasel');
  close(app.fitStats(h, fit(h, {})).dynamo, 168);
  close(app.fitStats(h, fit(h, {lo: ['Dynamo-Regler', null, null]})).dynamo, 168 * 1.15);
  close(app.fitStats(h, fit(h, {mid: ['Solarzelle I', null, null]}), 2).solar, 120 / 2 ** 0.45);
});

test('game data: solar falloff matches the in-game 104 kW in the tau Ceti silicate belt', () => {
  const au = (120 / 104) ** (1 / 0.45);
  const belt = app.SYSINFO.tau.belts.find(b => b.ore === 'Silikatgestein');
  assert.ok(au >= belt.min && au <= belt.max, String(au));
});

test('game data: hull dynamo factors, Armadillo mining bonus, Sprungantrieb', () => {
  assert.equal(H('Moskva').dyn, 1.8);
  close(app.fitStats(H('Moskva'), fit(H('Moskva'), {})).dynamo, 216);
  const a = H('Armadillo'), f = fit(a, {hi: ['Bergbaulaser I', null, null]});
  close(app.fitStats(a, f).mine, 30 * 1.25);
  close(app.fitStats(a, {...f, lo: ['Abbauverstärker', null]}).mine, 30 * 1.35);
  // seit 0.7: Sprungantrieb im eigenen Sprung-Slot (5 CPU, 10 Netz, 10 % Verschleiß je Sprung), Antrieb bleibt
  const w = H('Weasel'), j = app.fitStats(w, fit(w, {jump: 'Sprungantrieb I'}));
  close(j.dynamo, 168); assert.equal(j.jw, 10); assert.equal(j.cpu, 5 + 5 + app.MOD['Kabelbaum M I'].cpu);
  const m = H('Matsushima'); assert.equal(app.fitStats(m, fit(m, {jump: 'Sprungantrieb I'})).jw, null);   // kein Sprung-Slot
  // altes Fitting mit Sprungantrieb als Antrieb wird umgezogen
  const c = app.cleanFit(w, {...app.emptyFit(w), drive: 'Sprungantrieb I'});
  assert.equal(c.drive, 'Antrieb I'); assert.equal(c.jump, 'Sprungantrieb I');
});

test('game data 0.7.2: new small ships Tyr, Maulwurf, Argonaut and hull warp bonuses', () => {
  const t = H('Tyr'), ts = app.fitStats(t, app.stdFit(t));
  close(ts.shield, 6000 * 1.25);                                     // Deflektor-Bonus +25 %
  const mw = H('Maulwurf'); close(app.fitStats(mw, fit(mw, {hi: ['Bergbaulaser I', null]})).mine, 30 * 1.15);
  const a = H('Argonaut'), as = app.fitStats(a, app.stdFit(a));
  assert.equal(as.pod, 2000); close(as.wf0, 0.245); close(as.wfA, 0.49); close(as.ws0, 0.25);
  const ms = app.fitStats(H('Matsushima'), app.stdFit(H('Matsushima')));
  close(ms.wfA, 0.98 * 3.0612);                                      // Starter: +206 % Warp-Treibstoff
});

test('Nachbrenner counts under thrust only', () => {
  const h = H('Weasel');
  const s = app.fitStats(h, fit(h, {mid: ['Nachbrenner', null, null]}));
  assert.equal(s.loadT, 12 + 80);
  assert.equal(s.loadS, 12);
  close(s.speedAB, (110 + 15) * 1.5);
});

test('cargo, speed and mining bonuses', () => {
  const h = H('Weasel');
  const s = app.fitStats(h, fit(h, {hi: ['Bergbaulaser I', 'Bergbaulaser II', null], lo: ['Frachtraumerweiterung I', 'Frachtraumerweiterung II', 'Abbauverstärker']}));
  close(s.cargo, 250 * (1 + 0.33 + 0.5));
  close(s.speed, (110 + 15) * (1 - 0.05 - 0.10));
  close(s.mine, (30 + 50) * 1.1);
  assert.equal(s.mineAvg, 0);   // ohne Solarzelle und Batterie kein Dauerabbau im Stand
  assert.equal(s.lst, 2);
});

test('defence: shield, armour, hull and resistances', () => {
  const h = H('Moskva');
  const s = app.fitStats(h, fit(h, {mid: ['Deflektor-Modul I', 'Deflektorverstärker I', null], lo: ['Panzerplatte I', 'Strukturverstärkung', 'Resistenzbeschichtung Ionen II']}));
  close(s.shield, 6000 * 1.37);
  close(s.armor, 3000 * 1.37);
  close(s.hull, 3000 * 1.2);
  close(s.ehpT.I, s.shield / 0.75 + s.armor / 0.75 + s.hull);
  close(s.ehpT.B, s.shield + s.armor + s.hull);
  /* gemischter Schaden: HP ÷ durchschnittlich durchgelassener Anteil */
  const pass = (0.75 + 1 + 1) / 3;
  close(s.ehp, s.shield / pass + s.armor / pass + s.hull);
});

test('weapon bonuses: Waffenverstärker +10 %, Ionenfokussierer +10 % damage at 8 % slower rate', () => {
  const h = H('Weasel');
  close(app.fitStats(h, fit(h, {hi: ['Ionenkanone I', null, null], lo: ['Waffenverstärker', null, null]})).dps, 95 * 1.1);
  close(app.fitStats(h, fit(h, {hi: ['Ionenkanone I', 'Railgun I', null], lo: ['Ionenfokussierer', null, null]})).dps, 95 * 1.1 / 1.08 + 95);
});

test('cleanFit repairs slot counts, unknown modules and wrong harness size', () => {
  const h = H('Matsushima');
  const f = app.cleanFit(h, {drive: 'Antrieb II', harness: 'Kabelbaum L I', hi: ['Bergbaulaser I', 'Quatsch', 'Railgun I'], mid: ['Panzerplatte I'], lo: []});
  assert.deepEqual([...f.hi], ['Bergbaulaser I', null]);
  assert.deepEqual([...f.mid], [null, null]);
  assert.equal(f.harness, 'Kabelbaum S I');
  assert.equal(f.drive, 'Antrieb II');
  assert.deepEqual(JSON.parse(JSON.stringify(app.cleanFit(h, undefined))), JSON.parse(JSON.stringify(app.stdFit(h))));
});

/* Optimierer gegen vollständige Suche über dieselben Kandidaten */
function brute(h, role, P) {
  const C = {drive: app.MODS.filter(m => m.slot === 'drive' && (!P.t1 || !m.pricey)).map(m => m.n),
    har: app.MODS.filter(m => m.slot === 'har' && m.size === h.harness && (!P.t1 || !m.pricey)).map(m => m.n)};
  for (const k of ['hi', 'mid', 'lo']) C[k] = [null, ...app.MODS.filter(m => m.slot === k && m.fx !== 0 && (!P.t1 || !m.pricey) && app.relevant(m, role, P)).map(m => m.n)];
  const multi = (c, n, from = 0) => n === 0 ? [[]] : c.slice(from).flatMap((x, i) => multi(c, n - 1, from + i).map(r => [x, ...r]));
  let best = -Infinity;
  for (const hi of multi(C.hi, h.hi)) for (const mid of multi(C.mid, h.mid)) for (const lo of multi(C.lo, h.lo)) for (const drive of C.drive) for (const harness of C.har) {
    const f = app.roleOff(h, {drive, harness, hi, mid, lo, off: {}}, role, P);
    const s = app.fitScore(h, f, role, P, 1).score;
    if (s > best) best = s;
  }
  return best;
}
for (const [role, P] of [['bergbau', {}], ['bergbau', {autark: true}], ['fracht', {}], ['fracht', {fast: true}], ['allround', {t1: true}], ['kampf', {t1: true}]]) {
  test(`optimizer finds the brute-force optimum on the Matsushima: ${role} ${JSON.stringify(P)}`, () => {
    const h = H('Matsushima'), r = app.optimize(h, role, P, 1);
    assert.ok(r.ok);
    close(r.score, brute(h, role, P), 1e-6 * Math.abs(r.score));
  });
}

test('optimizer respects the preferences', () => {
  const h = H('Weasel');
  const names = r => [r.fit.drive, r.fit.harness, ...r.fit.hi, ...r.fit.mid, ...r.fit.lo].filter(Boolean);
  const t1 = app.optimize(h, 'kampf', {t1: true});
  assert.ok(names(t1).every(n => !/ II$/.test(n) && n !== 'Sprungantrieb I' && n !== 'Langrohr-Ionenkanone'));
  const sm = app.optimize(h, 'fracht', {smelt: true});
  assert.ok(names(sm).includes('Schmelze an Bord I'));
  const au = app.optimize(h, 'bergbau', {autark: true});
  assert.ok(names(au).includes('Solarzelle I') && au.stats.bat > 0 && au.stats.netS >= 0);
  const fast = app.optimize(h, 'fracht', {fast: true}), slow = app.optimize(h, 'fracht', {});
  assert.ok(fast.stats.speedAB >= slow.stats.speedAB);
});

test('mining fits: optimizer maximises sustained mining (energy-bound)', () => {
  for (const h of app.HULLS.filter(h => h.hi > 0)) {
    const r = app.optimize(h, 'bergbau', {});
    assert.ok(r.ok, h.id);
    assert.ok(r.stats.mineAvg > 0 && r.stats.mineAvg <= r.stats.mine + 1e-9, h.id);
    assert.ok(r.stats.ok, h.id);
  }
  assert.equal(app.optimize(H('GX3'), 'bergbau', {}).ok, false);   // GX3 hat keine High-Slots
});

test('dynamo scales with throttle, solar uses the in-game value when given', () => {
  const h = H('Armadillo');
  const f = fit(h, {hi: ['Bergbaulaser II', 'Bergbaulaser II', null], mid: ['Solarzelle I', 'Solarzelle I', null], lo: ['Batterie II', null], harness: 'Kabelbaum L II'});
  const a = app.fitStats(h, f, {au: 1, thr: 0.5});
  close(a.dynamo, 60);
  close(a.netT, 60 + 240 - (12 + 280) * 1.05);
  const b = app.fitStats(h, f, {au: 1, solarKw: 95});
  close(b.solar, 190);
  close(app.fitStats(h, f, {au: 2}).solar, 240 / 2 ** 0.45);
});

test('stable = everything on, standing and under thrust, with enough harness', () => {
  const h = H('Armadillo');
  const f = fit(h, {hi: ['Bergbaulaser II', 'Bergbaulaser II', null], mid: ['Solarzelle I', 'Solarzelle I', 'Schmelze an Bord I'], lo: ['Batterie II', null], harness: 'Kabelbaum L II', off: {hi0: true}});
  const s = app.fitStats(h, f);
  close(s.netAllS, 240 - (12 + 280 + 60) * 1.05);     // Schalter werden ignoriert
  assert.equal(s.stable, false);
  assert.equal(s.needSolar, Math.ceil((352 * 1.05 - 240) / 120));
  f.hi = ['Bergbaulaser I', null, null]; f.mid = ['Solarzelle I', 'Solarzelle I', 'Schmelze an Bord I'];
  const t = app.fitStats(h, f);
  close(t.netAllS, 240 - (12 + 90 + 60) * 1.05);
  assert.equal(t.stable, true);
});

test('optimizer preference "Komplett stabil" keeps every module running without deficit', () => {
  for (const id of ['Matsushima', 'Weasel', 'Armadillo']) for (const role of ['bergbau', 'allround', 'kampf']) {
    const h = H(id), r = app.optimize(h, role, {stable: true});
    if (!r.ok) continue;
    assert.equal(Object.keys(r.fit.off).length, 0, id + role);
    assert.ok(r.stats.stable && r.stats.netAllS >= 0, id + ' ' + role);
  }
  const r = app.optimize(H('Armadillo'), 'bergbau', {stable: true});
  assert.ok(r.ok && r.stats.mine > 0);
});

/* Nachgerechnete Spiel-Screenshots (Energie-&-Treibstoff-Fenster, 0.6.1-alpha) */
test('in-game check 1: Weasel, 3× Bergbaulaser I, 3× Solarzelle, Kabelbaum M I + Energieverstärker, Schub 0 %', () => {
  const h = H('Weasel');
  const f = fit(h, {drive: 'Antrieb I', harness: 'Kabelbaum M I', hi: ['Bergbaulaser I', 'Bergbaulaser I', 'Bergbaulaser I'], mid: ['Solarzelle I', 'Solarzelle I', 'Solarzelle I'], lo: ['Batterie I', 'Energieverstärker', null]});
  const s = app.fitStats(h, f, {au: 1, thr: 0, solarKw: 104});       // Spiel: Solar +312 / 360 kW
  close(s.solar, 312);
  close(s.dynMax, 168); close(s.dynamo, 0);                           // Spiel: Dynamo +0 / 168 kW
  close(s.harCap, 325);                                               // Spiel: Kabelbaum … / 325 kW
  assert.equal(Math.round(s.harLoad), 305);                           // Spiel: 305 / 325 kW
  assert.equal(Math.round(s.netS), 7);                                // Spiel: Leistung +7 kW
  assert.equal(s.bat, 3);
  // Staffel 1 im Spiel: 1,5 E + 3,0 E je AU, 2,0 % + 1,5 % je AU (Reichweite 29,0 AU bei 88,6 E); seit 0.7 ein Drittel Treibstoff:
  close(s.wf0 + s.wfA, 1.47); close(s.ws0 + s.wsA, 0.875);
  close((88.6 - s.wf0) / s.wfA, 89.91, 0.01);
  close(s.fuelFull, 0.02);
});

test('in-game check 2: Armadillo, 2× Bergbaulaser II + I, 3× Solarzelle, Kabelbaum L II, Antrieb II, Schub 50 %', () => {
  const h = H('Armadillo');
  const f = fit(h, {drive: 'Antrieb II', harness: 'Kabelbaum L II', hi: ['Bergbaulaser II', 'Bergbaulaser II', 'Bergbaulaser I'], mid: ['Solarzelle I', 'Solarzelle I', 'Solarzelle I'], lo: ['Batterie I', 'Abbauverstärker']});
  const s = app.fitStats(h, f, {au: 1, thr: 0.5, solarKw: 104});
  close(s.dynamo, 90); close(s.dynMax, 180);                          // Spiel: Dynamo +90 / 180 kW
  assert.equal(Math.round(s.harLoad), 401);                           // Spiel: 401 / 470 kW
  assert.equal(Math.round(s.netT), 1);                                // Spiel: Leistung +1 kW
  close(s.fuelNow, 0.011);                                            // Spiel: Verbrauch jetzt 0,011 E/s
  close((146.5 - s.wf0) / s.wfA, 178.06, 0.01);                       // Staffel 1 im Spiel 58,0 AU, seit 0.7 Spieldaten 0,49 + 0,82 je AU
});

test('in-game check 3: GX3, 2× Solarzelle + Schmelze, Batterie I + 3× Frachtraumerweiterung II, Antrieb I, Schub 10 %', () => {
  const h = H('GX3');
  assert.equal(h.dynOk, true);
  const f = fit(h, {drive: 'Antrieb I', harness: 'Kabelbaum S I', mid: ['Solarzelle I', 'Solarzelle I', 'Schmelze an Bord I'],
    lo: ['Batterie I', 'Frachtraumerweiterung II', 'Frachtraumerweiterung II', 'Frachtraumerweiterung II'], off: {mid2: true}});
  const s = app.fitStats(h, f, {au: 1, thr: 0.1, solarKw: 111.5});   // Spiel: Solar +223 / 240 kW
  assert.equal(s.cpu, 46); assert.equal(s.net, 41);                  // Spiel: CPU 46 / 95, Netzleistung 41 / 150
  close(s.cargo, 7500);                                               // Spiel: Fracht … / 7.500 m³ (3 × +50 % voll addiert)
  close(s.dynMax, 120); close(s.dynamo, 12);                          // Spiel: Antrieb (Dynamo) +12 / 120 kW
  close(s.fuelNow, 0.002);                                            // Spiel: Verbrauch jetzt 0,002 E/s
  assert.equal(Math.round(s.netT), 216);                              // Spiel: Leistung +216 kW (Schmelze aus)
  assert.equal(s.bat, 3);
  close((395.9 - s.wf0) / s.wfA, 403.48, 0.01);                       // Staffel 1 im Spiel 131,5 AU; seit 0.7 0,49 + 0,98 je AU
});

test('Station Mistral (tau Ceti): sell estimate = 85 % of base price matches the game at normal stock', () => {
  app.state = app.defaults();
  // Spiel, Markt „Kesslers Laden“, 08.12.2026: Verkaufspreis bei normalem Lager
  const seen = {'Strukturplatten': 361, 'Träger': 714, 'Spulen': 722, 'Düsen': 816, 'Harte Fokuslinse': 565, 'Präzisionslinse': 735, 'Emitter': 2932,
    'Kabelbaum S I': 935, 'Leiterkabel': 314, 'Schaltkreise': 675, 'Läufe': 1258, 'Speicherzellen': 739, 'Photozellen': 450,
    'Antrieb I': 1487, 'Kabelbaum M I': 16150, 'Kabelbaum L I': 31025, 'Sprungantrieb I': 96087};   // Sprungantrieb seit 0.7 billiger (Grundpreis 113.043)
  for (const [g, p] of Object.entries(seen)) assert.ok(Math.abs(app.sellEst(g) - p) <= 1.5, `${g}: ${app.sellEst(g)} vs ${p}`);
});

test('a battery is mandatory: without one the fit is invalid and every optimizer fit has one (0.7.2: Ablegen geht nicht)', () => {
  const h = H('GX3');
  const s = app.fitStats(h, fit(h, {lo: ['Frachtraumerweiterung I', 'Frachtraumerweiterung I', 'Frachtraumerweiterung I', 'Frachtraumerweiterung I']}));
  assert.equal(s.ok, false);
  assert.ok(s.issues.some(([k, m]) => k === 'err' && m.includes('Keine Batterie')));
  const t = app.fitStats(h, fit(h, {lo: ['Batterie I', 'Frachtraumerweiterung I', 'Frachtraumerweiterung I', 'Frachtraumerweiterung I']}));
  assert.ok(!t.issues.some(([, m]) => m.includes('Keine Batterie')));
  for (const id of ['GX3', 'Argonaut', 'Matsushima', 'Tyr'])
    for (const [role, P] of [['fracht', {stable: true}], ['fracht', {}], ['kampf', {}], ['allround', {}]]) {
      const r = app.optimize(H(id), role, P);
      if (r.ok) assert.ok(r.stats.bat > 0, `${id} ${role} ${JSON.stringify(P)} ohne Batterie`);
    }
});

test('Werft-Upgrades (Spieldaten 0.7.3): Preise 1/5/25/125 Mio, CPU +5, Netz/Fracht/Struktur/Ablator +5 % je Stufe', () => {
  assert.deepEqual([1, 2, 3, 4].map(app.upgPrice), [1e6, 5e6, 25e6, 125e6]);
  assert.equal(app.upgSpent(4), 156e6);
  const w = H('Weasel'), u = app.upHull(w, {cpu: 4, net: 2, cargo: 1, hull: 3});
  assert.equal(u.cpu, 134);                       // Spieldaten: „Der Weasel (114 CPU) hat mit allen vier Stufen 134“
  close(u.net, 185 * 1.1);
  assert.equal(app.upHull(w, {}), w);             // ohne Upgrades unverändert
  const g = H('GX3'), f = fit(g, {lo: ['Batterie I', 'Frachtraumerweiterung II', 'Frachtraumerweiterung II', 'Frachtraumerweiterung II']});
  close(app.fitStats(g, f).cargo, 7500);
  close(app.fitStats(app.upHull(g, {cargo: 2}), f).cargo, 3000 * (1 + 1.5 + 0.1));   // addiert mit den Modulboni
  const s = app.fitStats(app.upHull(w, {hull: 2}), fit(w, {}));
  close(s.hull, 2000 * 1.1); close(s.armor, 2000 * 1.1);
  assert.equal(app.upHull(w, {cpu: 9}).cpu, 134);  // höchstens Stufe 4
});

test('Linsen (Spieldaten 0.7.3): Präzisionslinse +35 % Ertrag, 8 Zyklen; Harte Fokuslinse 30 Zyklen', () => {
  const a = H('Armadillo'), f = fit(a, {hi: ['Bergbaulaser I', null, null]});
  const n = app.fitStats(a, f, {au: 1}), p = app.fitStats(a, f, {au: 1, lens: 'Präzisionslinse'}), hd = app.fitStats(a, f, {au: 1, lens: 'Harte Fokuslinse'});
  close(n.mine, 30 * 1.25); close(p.mine, 30 * 1.35 * 1.25); close(hd.mine, 30 * 1.25);
  close(n.lensH, 2 * 60 / 10); close(p.lensH, 2 * 60 / 8); close(hd.lensH, 2 * 60 / 30);
  assert.equal(app.fitStats(a, f, {au: 1, lens: 'Unsinn'}).lens, 'Fokuslinse');
});

test('Dauerabbau: Spiel-Screenshot 21.12. (Armadillo 3× Laser II, 3 Solar je 85 kW) = −199 kW, Laser nur ~55 % der Zeit', () => {
  const a = H('Armadillo'), f = fit(a, {hi: ['Bergbaulaser II', 'Bergbaulaser II', 'Bergbaulaser II'], mid: ['Solarzelle I', 'Solarzelle I', 'Solarzelle I'], lo: ['Batterie II', 'Abbauverstärker'], harness: 'Kabelbaum L II'});
  const s = app.fitStats(a, f, {au: 1, thr: 0, solarKw: 85});
  close(s.netS, 255 - 432 * 1.05);                     // Spiel: −199 kW
  close(s.duty, (255 - 12 * 1.05) / (420 * 1.05));
  close(s.mineAvg, s.mine * s.duty);
  assert.ok(s.fillCont > s.fillMin && s.fillMin > s.cargo / s.mine);
  // ein Laser weniger: gleicher Dauerabbau
  const f2 = {...f, hi: ['Bergbaulaser II', 'Bergbaulaser II', null]}, s2 = app.fitStats(a, f2, {au: 1, thr: 0, solarKw: 85});
  close(s2.mineAvg, s.mineAvg);
  // Optimierer bei ~2,2 AU: kein drittes Laser-II mehr, das nur die Batterie leert
  const r = app.optimize(a, 'bergbau', {}, {au: 2.2, thr: 0});
  assert.ok(r.ok && r.fit.hi.filter(Boolean).length <= 2 && r.stats.mineAvg >= 107, JSON.stringify(r.fit.hi));
});
