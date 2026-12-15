import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTempPassword, isServerComputer } from './account.js';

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
