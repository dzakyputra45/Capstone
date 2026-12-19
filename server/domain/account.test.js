import test from 'node:test';
import assert from 'node:assert/strict';
import { assignUsernames, cleanUsername, generateTempPassword, isServerComputer, isValidUsername } from './account.js';
import { hydrateDb } from '../repositories/store.js';

test('sandi sementara memenuhi syarat panjang dan selalu berbeda', () => {
  const list = Array.from({ length: 100 }, generateTempPassword);
  for (const p of list) assert.match(p, /^[2-9a-hjkmnp-tv-z]{4}(-[2-9a-hjkmnp-tv-z]{4}){2}$/);
  assert.equal(new Set(list).size, 100);
});

const req = (remoteAddress, headers) => ({ socket: { remoteAddress }, headers });

test('ubah sandi langsung hanya dari browser di laptop server', () => {
  const same = { host: 'localhost:3001', origin: 'http://localhost:3001' };
  assert.equal(isServerComputer(req('127.0.0.1', same)), true);
  assert.equal(isServerComputer(req('::1', same)), true);
  assert.equal(isServerComputer(req('::ffff:127.0.0.1', { host: '127.0.0.1:3001' })), true);
});

test('HP, proxy, dan situs lain ditolak', () => {
  const host = 'localhost:3001';
  assert.equal(isServerComputer(req('192.168.1.7', { host, origin: 'http://localhost:3001' })), false, 'HP memalsukan header');
  assert.equal(isServerComputer(req('127.0.0.1', { host, 'x-forwarded-for': '192.168.1.7' })), false, 'lewat proxy');
  assert.equal(isServerComputer(req('127.0.0.1', { host: '127.0.0.1:3001', origin: 'http://192.168.1.5:5173' })), false, 'lewat vite');
  assert.equal(isServerComputer(req('127.0.0.1', { host, origin: 'https://situs-jahat.com' })), false, 'situs lain');
  assert.equal(isServerComputer(req('127.0.0.1', { host, origin: 'null' })), false, 'iframe sandbox');
  assert.equal(isServerComputer(req('127.0.0.1', { host: 'jahat.com:3001', origin: 'http://jahat.com:3001' })), false, 'DNS rebinding');
  assert.equal(isServerComputer(req('127.0.0.1', {})), false);
});

test('username: huruf kecil, angka, titik, garis; 3-20 karakter', () => {
  assert.equal(cleanUsername('  Budi.S '), 'budi.s');
  for (const ok of ['budi', 'owner', 'siti_2', 'a-b']) assert.equal(isValidUsername(ok), true, ok);
  for (const bad of ['', 'ab', 'a'.repeat(21), 'budi s', 'budi@x.id', 'Budi']) assert.equal(isValidUsername(bad), false, bad);
});

test('akun lama mendapat username dari bagian depan email, tanpa bentrok', () => {
  const records = [
    { email: 'owner@anggrekastuti.id' },
    { email: 'budi@a.id' },
    { email: 'Budi@b.id' },
    { email: 'x+@b.id' },
    { email: 'a'.repeat(40) + '@b.id' },
    { username: 'sri' },
  ];
  assignUsernames(records);
  const names = records.map((r) => r.username);
  assert.deepEqual(names.slice(0, 3), ['owner', 'budi', 'budi2']);
  assert.equal(names[5], 'sri');
  assert.equal(new Set(names).size, 6);
  assert.ok(names.every(isValidUsername), names.join());
  assert.equal(records[1].email, 'budi@a.id', 'email lama tidak dihapus');
});

test('data yang sudah berisi akun tidak membutuhkan sandi awal di Vercel', () => {
  process.env.VERCEL = '1';
  try {
    assert.equal(hydrateDb({ users: [{ id: 'u-1', username: 'owner' }] }).users.length, 1);
    assert.throws(() => hydrateDb(null), /DEFAULT_DEMO_PASSWORD/);
  } finally {
    delete process.env.VERCEL;
  }
});

test('data tersimpan yang masih memakai email tetap bisa dibaca', () => {
  const core = { users: [{ id: 'u-1', email: 'owner@anggrekastuti.id', passwordHash: 'x' }], invites: { t: { email: 'sri@a.id' } } };
  const db = hydrateDb(core);
  assert.equal(db.users[0].username, 'owner');
  assert.equal(db.users[0].passwordHash, 'x');
  assert.equal(db.invites.t.username, 'sri');
  assert.deepEqual(hydrateDb(null).users.map((u) => u.username), ['owner']);
});

test('hanya ada peran owner dan pegawai; peran lama menjadi pegawai', () => {
  const core = {
    users: [{ id: 'a', username: 'owner', role: 'owner' }, { id: 'b', username: 'budi', role: 'operator' }, { id: 'c', username: 'siti', role: 'pengamat' }],
    invites: { t: { username: 'sri', role: 'operator' } },
  };
  const db = hydrateDb(core);
  assert.deepEqual(db.users.map((u) => u.role), ['owner', 'pegawai', 'pegawai']);
  assert.equal(db.invites.t.role, 'pegawai');
});
