import {test, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

const app = load();
beforeEach(() => { app.state = app.defaults(); });
const smelt = (label) => app.RECS().find(r => r.label === label);
const outs = r => Object.fromEntries(r.outs.map(o => [o.good, o.qty]));

test('Raffinerie mode uses the refinery smelting recipes only', () => {
  app.state.settings.yieldMode = 'raff';
  const rs = app.RECS().filter(r => r.outs && /schmelzen|gewinnen|herauslösen|zerlegen und/.test(r.label));
  assert.ok(rs.length >= 8);
  assert.ok(rs.every(r => r.where === 'Raffinerie'));
  assert.deepEqual(outs(smelt('Silikatgestein schmelzen')), {Silizium: 16, Sauerstoff: 21, Aluminium: 5, Schlacke: 10});
});

test('Schmelze-an-Bord mode uses the real on-board values and derives missing ones', () => {
  app.state.settings.yieldMode = 'bord';
  const rs = app.RECS().filter(r => r.outs && r.where !== 'Fabrik');
  assert.ok(rs.every(r => r.where === 'Schmelze an Bord'));
  assert.deepEqual(outs(smelt('Silikatgestein schmelzen (Bord)')), {Silizium: 12, Sauerstoff: 16, Aluminium: 4, Schlacke: 8});
  assert.equal(smelt('Silikatgestein schmelzen'), undefined);
  /* Eisen-Nickel-Erz hat keine Bord-Variante: 25 Eisen ÷ 0,9 × 0,7 = 19,4 → 19, 7 Nickel → 5; 3-fache Dauer, keine Gebühr */
  const en = smelt('Eisen-Nickel-Erz schmelzen (Bord, berechnet)');
  assert.deepEqual(outs(en), {Eisen: 19, Nickel: 5});
  assert.equal(en.secs, 120);
  assert.equal(en.fee, 0);
});

test('the on-board derivation matches the real pairs closely', () => {
  /* Prüft die Herleitung an den Erzen, für die beide Varianten Spielwerte haben */
  const st = app.defaults(), ref = st.recipes.filter(r => r.outs && r.where === 'Raffinerie'), bord = st.recipes.filter(r => r.outs && r.where === 'Schmelze an Bord');
  for (const b of bord) {
    const r = ref.find(x => x.ing[0].good === b.ing[0].good);
    assert.equal(b.secs, r.secs * 3, b.label);
    for (const o of b.outs) { const q = r.outs.find(x => x.good === o.good).qty; assert.ok(Math.abs(Math.floor(q / 0.9 * 0.7) - o.qty) <= 1, b.label + ' ' + o.good); }
  }
});

test('Volle Menge scales refinery outputs to 100 %', () => {
  app.state.settings.yieldMode = 'voll';
  assert.deepEqual(outs(smelt('Silikatgestein schmelzen (volle Menge)')), {Silizium: 17, Sauerstoff: 23, Aluminium: 5, Schlacke: 11});
  assert.ok(!app.RECS().some(r => r.where === 'Schmelze an Bord' && r.outs));
  assert.equal(app.outPerPass({yield: 7, exact: false, where: 'Raffinerie'}), 7);
});

test('Schmelze an Bord applies 70 % to non-exact Raffinerie/Bordschmelze recipes', () => {
  app.state.settings.yieldMode = 'bord';
  assert.equal(app.outPerPass({yield: 10, exact: false, where: 'Raffinerie/Bordschmelze'}), 7);
  app.state.settings.yieldMode = 'raff';
  assert.equal(app.outPerPass({yield: 10, exact: false, where: 'Raffinerie/Bordschmelze'}), 9);
});

test('old setting "Raffinerie-Rezepte laufen auf" migrates to the yield switch', () => {
  const s = app.defaults(); s.settings.refit = 'Schmelze an Bord';
  assert.equal(app.sanitize(s).settings.yieldMode, 'bord');
  assert.equal(s.settings.refit, undefined);
  const t = app.defaults();
  assert.equal(app.sanitize(t).settings.yieldMode, 'raff');
});

test('the inventory planner follows the yield switch', () => {
  app.ui.inv = {pb: 'base', wh: {Fabrik: true, Raffinerie: true, 'Schmelze an Bord': true, Labor: true}};
  app.state.inv = {'Silikatgestein': 60};
  const run = m => { app.state.settings.yieldMode = m; const P = app.planInv(); return P.plan.map(p => p.r.label); };
  assert.ok(run('raff').every(l => !/Bord/.test(l)));
  assert.ok(run('bord').every(l => !/^Silikatgestein schmelzen$/.test(l)));
  const v = run('voll'); assert.ok(v.length === 0 || v.some(l => /volle Menge/.test(l)) || v.every(l => !/schmelzen/.test(l)));
});
