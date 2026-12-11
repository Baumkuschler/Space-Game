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
  assert.ok(R.mix && R.mix.total >= R.rows[0].max - 1);
});
