import test from 'node:test';
import assert from 'node:assert/strict';
import { parseThresholds } from './thresholds.js';

test('angka bebas diterima, termasuk di luar 15-40, selisih kecil, dan desimal', () => {
  assert.deepEqual(parseThresholds(30, 25), { upper: 30, lower: 25 });
  assert.deepEqual(parseThresholds(50, 10), { upper: 50, lower: 10 });
  assert.deepEqual(parseThresholds(28.5, 28), { upper: 28.5, lower: 28 });
  assert.deepEqual(parseThresholds(5, -3), { upper: 5, lower: -3 });
});

test('dibulatkan ke 0,1 seperti bacaan sensor', () => {
  assert.deepEqual(parseThresholds(28.04, 27.96), null); // keduanya menjadi 28
  assert.deepEqual(parseThresholds(29.94, 25.06), { upper: 29.9, lower: 25.1 });
});

test('atas harus lebih tinggi dari bawah', () => {
  assert.equal(parseThresholds(25, 25), null);
  assert.equal(parseThresholds(20, 25), null);
});

test('bukan angka atau di luar rentang sensor ditolak', () => {
  for (const bad of [NaN, Infinity, '30', null, undefined, 126]) assert.equal(parseThresholds(bad, 25), null, String(bad));
  assert.equal(parseThresholds(30, -41), null);
});
