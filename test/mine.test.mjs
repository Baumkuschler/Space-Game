import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

test('Was abbauen: tau Ceti rechnet seine drei Erze, Eisen-Nickel-Erz vorn, Bestand bleibt unberührt', () => {
  const A = load();
  A.state.inv = {Eisen: 5};
  const {ores} = A.mineOres();
  assert.deepEqual([...ores].sort(), ['Eisen-Nickel-Erz', 'Kohlenstoff-Erz', 'Silikatgestein']);
  const R = A.mineRank(1000);
  assert.deepEqual(A.state.inv, {Eisen: 5});
  assert.equal(R.rows[0].g, 'Eisen-Nickel-Erz');
  for (const r of R.rows) { assert.ok(r.max >= r.one - 1 && r.one >= r.raw - 1, r.g); }
  assert.ok(!R.mix || R.mix.max / R.mix.mt > R.rows[0].max / R.rows[0].mt);   // Mix nur, wenn besser
  A.state.settings.depthF = 1;   // flache Märkte (Staffel-1-Tiefe): dann lohnt der Mix
  const R1 = A.mineRank(1000);
  assert.ok(R1.mix && R1.mix.max / R1.mix.mt > R1.rows[0].max / R1.rows[0].mt);
  delete A.state.settings.depthF;
  const si = R.rows.find(r => r.g === 'Silikatgestein'), ki = R.rows.find(r => r.g === 'Kohlenstoff-Erz');
  assert.equal(si.mt * 1.5, ki.mt);  /* 60 statt 40 m³ je Zyklus */
});
