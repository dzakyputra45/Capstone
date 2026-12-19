import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBasePath } from './base-path.js';

test('folder aplikasi selalu diawali dan diakhiri garis miring', () => {
  assert.equal(normalizeBasePath('/anggria/'), '/anggria/');
  assert.equal(normalizeBasePath('anggria'), '/anggria/');
  assert.equal(normalizeBasePath('/capstone/anggria'), '/capstone/anggria/');
});

test('kosong atau tidak diisi berarti dipasang di akar', () => {
  assert.equal(normalizeBasePath(undefined), '/');
  assert.equal(normalizeBasePath(''), '/');
  assert.equal(normalizeBasePath('/'), '/');
  assert.equal(normalizeBasePath('  '), '/');
});
