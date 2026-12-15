import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadingFilter } from './sensor.js';

test('bacaan wajar diterima, termasuk malam yang sejuk', () => {
  const check = createReadingFilter();
  assert.equal(check(27.4, 68), 'ok');
  assert.equal(check(16, 90), 'ok');
});

test('suhu 0 dan 0,2 derajat diabaikan', () => {
  assert.equal(createReadingFilter()(0, 68), 'skip');
  assert.equal(createReadingFilter()(0.2, 68), 'skip');
});

test('kelembapan 0 persen diabaikan', () => {
  assert.equal(createReadingFilter()(27, 0), 'skip');
});

test('tiga salah baca berturut-turut dianggap sensor gagal', () => {
  const check = createReadingFilter();
  assert.deepEqual([check(0, 0), check(0, 0), check(0, 0), check(0, 0)], ['skip', 'skip', 'failed', 'failed']);
});

test('satu bacaan wajar mengulang hitungan', () => {
  const check = createReadingFilter();
  check(0, 0);
  check(0, 0);
  assert.equal(check(27, 68), 'ok');
  assert.equal(check(0, 0), 'skip');
});
