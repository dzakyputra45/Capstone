// Skenario SOP Capstone bagian 7: login, tambah, ubah, hapus data, dan validasi akses.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, TEST_PASSWORD } from './test-server.js';

let srv;
before(async () => {
  srv = await startTestServer({ staff: ['budi', 'siti', 'rina'] });
});
after(() => srv.stop());

const usernames = (users) => users.map((u) => u.username).sort();

test('login: sandi benar masuk, sandi salah ditolak', async () => {
  assert.ok(await srv.login('owner'));
  const wrong = await srv.call('POST', '/api/auth/login', { username: 'owner', password: 'salah-sekali-123' });
  assert.equal(wrong.status, 401);
});

test('tambah: owner mengundang pegawai, pegawai mengaktifkan akunnya lalu bisa masuk', async () => {
  const owner = await srv.login('owner');
  const invite = await srv.call('POST', '/api/users/invite', { name: 'Dewi', username: 'dewi', role: 'pegawai' }, owner);
  assert.equal(invite.status, 200);
  const token = invite.json.path.split('/').pop();
  assert.equal((await srv.call('POST', `/api/invites/${token}/accept`, { password: TEST_PASSWORD })).status, 200);
  assert.ok(await srv.login('dewi'));
  assert.ok(usernames((await srv.call('GET', '/api/users', null, owner)).json.users).includes('dewi'));
});

test('ubah: peran, status aktif, dan username bisa diubah', async () => {
  const owner = await srv.login('owner');
  const role = await srv.call('PATCH', '/api/users/u-siti/role', { role: 'owner' }, owner);
  assert.equal(role.json.users.find((u) => u.id === 'u-siti').role, 'owner');
  await srv.call('PATCH', '/api/users/u-siti/role', { role: 'pegawai' }, owner);

  const off = await srv.call('PATCH', '/api/users/u-siti/toggle', null, owner);
  assert.equal(off.json.users.find((u) => u.id === 'u-siti').isActive, false);
  assert.equal(await srv.login('siti'), undefined);
  await srv.call('PATCH', '/api/users/u-siti/toggle', null, owner);

  const siti = await srv.login('siti');
  const rename = await srv.call('POST', '/api/auth/change-username', { username: 'siti.a', password: TEST_PASSWORD }, siti);
  assert.equal(rename.status, 200);
  assert.ok(await srv.login('siti.a'));
});

test('hapus: owner menghapus pegawai, akunnya hilang dan sesinya berakhir', async () => {
  const owner = await srv.login('owner');
  const budi = await srv.login('budi');
  const res = await srv.call('DELETE', '/api/users/u-budi', null, owner);
  assert.equal(res.status, 200);
  assert.ok(!usernames(res.json.users).includes('budi'));
  assert.equal((await srv.call('GET', '/api/auth/me', null, budi)).status, 401);
  assert.equal(await srv.login('budi'), undefined);
  assert.ok(srv.saved().users.every((u) => u.id !== 'u-budi'));
  assert.equal((await srv.call('DELETE', '/api/users/u-budi', null, owner)).status, 404);
});

test('hapus: owner tidak bisa menghapus akunnya sendiri, id palsu ditolak', async () => {
  const owner = await srv.login('owner');
  const self = await srv.call('DELETE', '/api/users/u-1', null, owner);
  assert.equal(self.status, 400);
  for (const id of ['__proto__', 'constructor', 'tidak-ada']) {
    assert.equal((await srv.call('DELETE', `/api/users/${id}`, null, owner)).status, 404, id);
  }
});

test('validasi akses: pegawai dan tamu tidak bisa menghapus pengguna', async () => {
  const rina = await srv.login('rina');
  assert.equal((await srv.call('DELETE', '/api/users/u-siti', null, rina)).status, 403);
  assert.equal((await srv.call('DELETE', '/api/users/u-siti')).status, 401);
  assert.ok(srv.saved().users.some((u) => u.id === 'u-siti'));
});

test('log aktivitas dikirim per halaman', async () => {
  const owner = await srv.login('owner');
  const first = await srv.call('GET', '/api/audit?page=1&limit=3', null, owner);
  assert.equal(first.status, 200);
  assert.equal(first.json.logs.length, 3);
  assert.equal(first.json.page, 1);
  assert.ok(first.json.total > 3);
  assert.equal(first.json.hasMore, true);
  const second = await srv.call('GET', '/api/audit?page=2&limit=3', null, owner);
  assert.notDeepEqual(second.json.logs.map((l) => l.id), first.json.logs.map((l) => l.id));
  // Batas per halaman tidak bisa dibuat terlalu besar
  const huge = await srv.call('GET', '/api/audit?limit=100000', null, owner);
  assert.ok(huge.json.logs.length <= 100);
  assert.equal(huge.json.limit, 100);
});

test('isi permintaan lebih dari 10 KB ditolak', async () => {
  const owner = await srv.login('owner');
  const big = JSON.stringify({ name: 'x'.repeat(11 * 1024), username: 'besar', role: 'pegawai' });
  assert.equal((await srv.call('POST', '/api/users/invite', big, owner)).status, 413);
  const photo = 'data:image/jpeg;base64,' + 'A'.repeat(9_500);
  assert.equal((await srv.call('POST', '/api/auth/photo', { photo }, owner)).status, 400);
});
