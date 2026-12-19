import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { hydrateDb, takeGeneratedSeedPassword, verifyPassword } from './store.js';

afterEach(() => {
  delete process.env.DEFAULT_DEMO_PASSWORD;
  delete process.env.VERCEL;
  takeGeneratedSeedPassword();
});

test('tanpa DEFAULT_DEMO_PASSWORD, sandi awal owner dibuat acak dan diserahkan sekali', () => {
  const first = hydrateDb(null).users[0];
  const password = takeGeneratedSeedPassword();
  assert.ok(password && password.length >= 10, 'sandi acak harus ada dan cukup panjang');
  assert.ok(verifyPassword(password, first.passwordHash));
  assert.equal(takeGeneratedSeedPassword(), null, 'sandi hanya diserahkan sekali');

  hydrateDb(null);
  assert.notEqual(takeGeneratedSeedPassword(), password, 'setiap database baru mendapat sandi berbeda');
});

test('DEFAULT_DEMO_PASSWORD dipakai bila diisi', () => {
  process.env.DEFAULT_DEMO_PASSWORD = 'SandiDariEnv2026';
  const owner = hydrateDb(null).users[0];
  assert.ok(verifyPassword('SandiDariEnv2026', owner.passwordHash));
  assert.equal(takeGeneratedSeedPassword(), null, 'sandi dari .env tidak perlu ditampilkan');
});

test('DEFAULT_DEMO_PASSWORD yang terlalu pendek ditolak', () => {
  process.env.DEFAULT_DEMO_PASSWORD = 'pendek';
  assert.throws(() => hydrateDb(null), /DEFAULT_DEMO_PASSWORD/);
});

test('di Vercel, sandi awal wajib dari environment variable', () => {
  process.env.VERCEL = '1';
  assert.throws(() => hydrateDb(null), /DEFAULT_DEMO_PASSWORD/);
});

test('kode penyimpanan tidak memuat sandi tetap', () => {
  const source = fs.readFileSync(new URL('./store.js', import.meta.url), 'utf-8');
  assert.doesNotMatch(source, /DEFAULT_PASSWORD\s*=\s*['"`]/);
});
