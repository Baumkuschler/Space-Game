import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from './load.mjs';

const app = load();

test('parseNum reads German number formats', () => {
  const cases = [
    ['12', 12], ['12,5', 12.5], ['0,5', 0.5], ['1.234,5', 1234.5],
    ['1.234', 1234], ['1.234.567', 1234567], ['1 000', 1000], [' 42 ', 42], ['-3', -3],
  ];
  for (const [t, want] of cases) assert.equal(app.parseNum(t), want, JSON.stringify(t));
});

test('parseNum keeps a dot as decimal point when it is not a thousands group', () => {
  assert.equal(app.parseNum('1.5'), 1.5);
  assert.equal(app.parseNum('1.23'), 1.23);
  assert.equal(app.parseNum('12.3456'), 12.3456);
});

test('parseNum returns null for empty or non-numeric input', () => {
  for (const t of ['', '   ', 'abc', null, undefined]) assert.equal(app.parseNum(t), null, String(t));
});

test('numOf reads OCR quantities and fixes O/l/I/| confusions', () => {
  assert.equal(app.numOf('120'), 120);
  assert.equal(app.numOf('1.200'), 1200);
  assert.equal(app.numOf('x12'), 12);
  assert.equal(app.numOf('1O'), 10);
  assert.equal(app.numOf('l2'), 12);
  assert.equal(app.numOf('abc'), null);
  assert.equal(app.numOf('0'), null);
});

test('ocrNums pulls every number out of a price line', () => {
  assert.deepEqual([...app.ocrNums('1.250 1.300 Cr')], [1250, 1300]);
  assert.deepEqual([...app.ocrNums('2O0 3l0')], [200, 310]);
  assert.deepEqual([...app.ocrNums('kein Preis')], []);
});
