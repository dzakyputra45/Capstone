import test from 'node:test';
import assert from 'node:assert/strict';
import { loginLimits, lockedMinutes, pruneAttempts, recordFailure, clearFailures } from './login-guard.js';

const MIN = 60_000;
const fail = (store, user, ip, times, now = 0) => {
  for (let i = 0; i < times; i++) recordFailure(store, loginLimits(user, ip), now);
};

test('5 kali salah dari satu alamat mengunci 15 menit, lalu terbuka lagi', () => {
  const store = {};
  fail(store, 'owner', '1.1.1.1', 4);
  assert.equal(lockedMinutes(store, loginLimits('owner', '1.1.1.1'), 0), 0);
  fail(store, 'owner', '1.1.1.1', 1);
  assert.equal(lockedMinutes(store, loginLimits('owner', '1.1.1.1'), 0), 15);
  assert.equal(lockedMinutes(store, loginLimits('owner', '1.1.1.1'), 15 * MIN), 0);
});

test('percobaan orang lain tidak mengunci pemilik akun di alamat berbeda', () => {
  const store = {};
  fail(store, 'owner', '6.6.6.6', 20);
  assert.equal(lockedMinutes(store, loginLimits('owner', '1.1.1.1'), 0), 0);
});

test('satu alamat yang mencoba banyak username ikut dibatasi', () => {
  const store = {};
  for (let i = 0; i < 20; i++) fail(store, `orang${i}`, '6.6.6.6', 1);
  assert.ok(lockedMinutes(store, loginLimits('belum-dicoba', '6.6.6.6'), 0) > 0);
});

test('tebakan dari banyak alamat ke satu akun tetap dibatasi', () => {
  const store = {};
  for (let i = 0; i < 50; i++) fail(store, 'owner', `6.6.6.${i}`, 1);
  assert.ok(lockedMinutes(store, loginLimits('owner', '7.7.7.7'), 0) > 0);
});

test('berhasil masuk menghapus hitungan; catatan lama dan berlebih dibuang', () => {
  const store = {};
  fail(store, 'owner', '1.1.1.1', 4);
  clearFailures(store, loginLimits('owner', '1.1.1.1'));
  fail(store, 'owner', '1.1.1.1', 4);
  assert.equal(lockedMinutes(store, loginLimits('owner', '1.1.1.1'), 0), 0);
  assert.deepEqual(pruneAttempts({ a: { count: 1, at: 0, lockUntil: 0 } }, 16 * MIN), {});
  const many = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`k${i}`, { count: 1, at: i, lockUntil: 0 }]));
  const kept = pruneAttempts(many, 5000);
  assert.equal(Object.keys(kept).length, 1000);
  assert.ok(kept.k4999 && !kept.k0);
});
