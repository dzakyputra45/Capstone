import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareForCloud } from './pindah-data.js';
import { coreOf, hashPassword, hydrateDb } from './repositories/store.js';

function localFile(password) {
  const core = coreOf(hydrateDb(null));
  core.users.push({ id: 'u-2', name: 'Sri', username: 'sri', role: 'pegawai', isActive: true });
  for (const user of core.users) user.passwordHash = hashPassword(password);
  core.users[0].email = 'owner@anggrekastuti.id';
  core.sessions = { abc: { userId: 'u-1', expiresAt: '2999-01-01' } };
  core.failedLogins = { x: { count: 1, at: Date.now(), lockUntil: 0 } };
  core.invites = { lama: { username: 'a', used: true }, baru: { username: 'sri', used: false, createdAt: Date.now() } };
  core.live = { ...core.live, temperature: 28, espOnline: true, lastDataTimestamp: 1 };
  core.settings.upperThreshold = 31;
  core.dailyTelemetry = { '2026-12-15': { date: '2026-12-15', count: 3 } };
  return { ...core, chartHistory: [{ ts: 1, t: 28, h: 70 }], auditLog: [{ id: 'a' }] };
}

test('tanpa owner aktif, pemindahan dihentikan', () => {
  const local = localFile('SandiKuat2026x');
  local.users[0].isActive = false;
  const { problems } = prepareForCloud(local);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /owner/);
});

test('yang dipindah: akun, pengaturan, laporan, grafik, log', () => {
  const { core, chart, audit, problems } = prepareForCloud(localFile('SandiKuat2026x'));
  assert.deepEqual(problems, []);
  assert.deepEqual(core.users.map((u) => u.username), ['owner', 'sri']);
  assert.equal(core.settings.upperThreshold, 31);
  assert.equal(core.dailyTelemetry['2026-12-15'].count, 3);
  assert.equal(chart.length, 1);
  assert.equal(audit.length, 1);
});

test('yang tidak dipindah: sesi, percobaan gagal, undangan terpakai, email lama, status alat', () => {
  const { core } = prepareForCloud(localFile('SandiKuat2026x'));
  assert.deepEqual(core.sessions, {});
  assert.deepEqual(core.failedLogins, {});
  assert.deepEqual(Object.keys(core.invites), ['baru']);
  assert.ok(core.users.every((u) => !('email' in u)));
  assert.equal(core.live.espOnline, false);
  assert.equal(core.device.requireDeviceKey, true);
});
