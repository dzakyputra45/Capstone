// Menjalankan server sungguhan dengan data sementara, lalu mencoba hal yang seharusnya ditolak.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { coreOf, hashPassword, hydrateDb } from './store.js';

const SERVER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'index.js');
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aa-sec-')), 'db.json');
const PORT = 3900 + Math.floor(Math.random() * 90);
const PASS = 'SandiUjiKeamanan1';
let server;

async function call(method, url, body, token, headers = {}) {
  const res = await fetch(`http://localhost:${PORT}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...headers },
    body: body && (typeof body === 'string' ? body : JSON.stringify(body)),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* bukan JSON */ }
  return { status: res.status, json, text, headers: res.headers };
}
const login = async (username, password = PASS) => (await call('POST', '/api/auth/login', { username, password })).json?.token;
const saved = () => JSON.parse(fs.readFileSync(file, 'utf-8'));

before(async () => {
  const db = coreOf(hydrateDb(null));
  for (const name of ['budi', 'siti']) db.users.push({ ...db.users[0], id: `u-${name}`, name, username: name, role: 'pegawai' });
  for (const user of db.users) user.passwordHash = hashPassword(PASS);
  // Telegram kosong, supaya tes tidak pernah memakai pengaturan bot yang asli
  db.telegram = { botToken: '', recipients: [], enabled: false, preferences: {} };
  fs.writeFileSync(file, JSON.stringify(db));
  const env = { ...process.env, DATA_FILE: file, PORT: String(PORT) };
  for (const key of Object.keys(env)) if (/^(KV_|UPSTASH_|TELEGRAM_|VERCEL|RESET_KEY|CRON_SECRET)/.test(key)) delete env[key];
  server = spawn(process.execPath, [SERVER], { env, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try { await call('GET', '/api/state'); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('server uji tidak menyala');
});
after(() => server.kill());

test('undangan palsu tidak bisa membuat akun', async () => {
  for (const name of ['__proto__', 'constructor', 'toString']) {
    assert.equal((await call('GET', `/api/invites/${name}`)).status, 404, name);
    assert.equal((await call('POST', `/api/invites/${name}/accept`, { password: PASS })).status, 404, name);
  }
  assert.equal(saved().users.length, 3);
});

test('token sesi palsu dan token di alamat ditolak', async () => {
  for (const token of ['__proto__', 'constructor', 'sess_salah']) {
    assert.equal((await call('GET', '/api/auth/me', null, token)).status, 401, token);
  }
  const token = await login('siti');
  assert.equal((await call('GET', `/api/auth/me?token=${token}`)).status, 401);
  assert.equal((await call('GET', '/api/auth/me', null, token)).status, 200);
});

test('token sesi dan sandi tidak tersimpan apa adanya', async () => {
  const token = await login('budi');
  const raw = JSON.stringify(saved());
  assert.ok(!raw.includes(token));
  assert.ok(!raw.includes(PASS));
});

test('setiap alamat owner menolak pegawai dan yang belum masuk', async () => {
  const routes = [
    ['GET', '/api/users'], ['POST', '/api/users/invite'], ['PATCH', '/api/users/u-1/toggle'], ['PATCH', '/api/users/u-1/role'],
    ['POST', '/api/users/u-1/reset-password'], ['GET', '/api/audit'], ['GET', '/api/devices'], ['POST', '/api/devices/rotate-key'],
    ['PATCH', '/api/devices/security'], ['GET', '/api/telegram'], ['POST', '/api/telegram'], ['GET', '/api/telegram/verify'], ['POST', '/api/telegram/test'],
  ];
  const staff = await login('budi');
  for (const [method, url] of routes) {
    const body = method === 'GET' ? undefined : {};
    assert.equal((await call(method, url, body)).status, 401, `${url} tanpa login`);
    assert.equal((await call(method, url, body, staff)).status, 403, `${url} pegawai`);
  }
});

test('pegawai bisa mengendalikan blower tetapi tidak bisa mengubah ambang', async () => {
  const staff = await login('budi');
  assert.equal((await call('POST', '/api/command', { action: 'set_mode', mode: 'manual' }, staff)).status, 200);
  assert.equal((await call('POST', '/api/command', { action: 'save_settings', upper: 50, lower: 10 }, staff)).status, 403);
});

test('owner hanya bisa mengundang peran owner atau pegawai', async () => {
  const owner = await login('owner');
  const invite = (role) => call('POST', '/api/users/invite', { name: 'Sri', username: 'sri', role }, owner);
  for (const role of ['operator', 'pengamat']) assert.equal((await invite(role)).status, 400, role);
  assert.equal((await invite('pegawai')).status, 200);
});

test('data untuk tamu tidak memuat data pengguna atau rahasia', async () => {
  const { text } = await call('GET', '/api/state');
  assert.doesNotMatch(text, /password|deviceKey|botToken|username|owner/i);
});

test('mengganti sandi mengeluarkan perangkat lain', async () => {
  const [here, other] = [await login('siti'), await login('siti')];
  assert.equal((await call('POST', '/api/auth/change-password', { currentPass: PASS, newPass: 'SandiBaruSiti1' }, here)).status, 200);
  assert.equal((await call('GET', '/api/auth/me', null, here)).status, 200);
  assert.equal((await call('GET', '/api/auth/me', null, other)).status, 401);
});

test('ganti username butuh sandi yang benar dan tidak boleh bentrok', async () => {
  const token = await login('siti', 'SandiBaruSiti1');
  const change = (username, password = 'SandiBaruSiti1', auth = token) =>
    call('POST', '/api/auth/change-username', { username, password }, auth);
  assert.equal((await change('sitibaru', PASS, null)).status, 401);
  assert.equal((await change('sitibaru', 'salah')).status, 400);
  assert.equal((await change('s i')).status, 400);
  assert.equal((await change('budi')).status, 409);
  assert.equal((await change('sri')).status, 409, 'dipesan undangan');
  const done = await change('  SitiBaru ');
  assert.equal(done.status, 200);
  assert.equal(done.json.user.username, 'sitibaru');
  assert.equal((await call('GET', '/api/auth/me', null, token)).json.user.username, 'sitibaru');
  assert.ok(await login('sitibaru', 'SandiBaruSiti1'));
  assert.equal(await login('siti', 'SandiBaruSiti1'), undefined);
});

test('foto profil: hanya gambar kecil yang diterima dan bisa dihapus', async () => {
  const token = await login('owner');
  const set = (photo, auth = token) => call('POST', '/api/auth/photo', { photo }, auth);
  const photo = 'data:image/jpeg;base64,' + 'A'.repeat(400);
  assert.equal((await set(photo, null)).status, 401);
  for (const bad of ['https://situs.lain/x.jpg', 'data:image/svg+xml;base64,AAAA', 'data:image/jpeg;base64,"><script>', 5, 'data:image/jpeg;base64,' + 'A'.repeat(15000)]) {
    assert.equal((await set(bad)).status, 400, String(bad).slice(0, 30));
  }
  assert.equal((await set(photo)).status, 200);
  assert.equal((await call('GET', '/api/auth/me', null, token)).json.user.photo, photo);
  assert.doesNotMatch((await call('GET', '/api/state')).text, /data:image/);
  assert.equal((await set(null)).status, 200);
  assert.equal((await call('GET', '/api/auth/me', null, token)).json.user.photo, undefined);
});

test('kunci alat yang diwajibkan benar-benar diperiksa', async () => {
  const owner = await login('owner');
  await call('PATCH', '/api/devices/security', { requireDeviceKey: true }, owner);
  const { deviceKey } = (await call('GET', '/api/devices', null, owner)).json.device;
  const reading = { t: 28, h: 70 };
  assert.equal((await call('POST', '/api/telemetry', reading)).status, 401);
  assert.equal((await call('POST', '/api/heartbeat', {}, null, { 'x-device-key': 'salah' })).status, 401);
  assert.equal((await call('POST', '/api/telemetry', reading, null, { 'x-device-key': deviceKey })).status, 200);
});

test('header pengaman terpasang dan situs lain tidak diizinkan membaca API', async () => {
  const { headers } = await call('GET', '/api/state', null, null, { Origin: 'https://situs-lain.com' });
  assert.equal(headers.get('access-control-allow-origin'), null);
  assert.equal(headers.get('x-powered-by'), null);
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.match(headers.get('content-security-policy'), /script-src 'self';.*frame-ancestors 'none'/);

  // Halaman di Vercel dikirim tanpa melewati Express, jadi header yang sama harus ada di vercel.json
  const vercel = JSON.parse(fs.readFileSync(path.join(path.dirname(SERVER), '..', 'vercel.json'), 'utf-8'));
  for (const { key, value } of vercel.headers[0].headers) assert.equal(headers.get(key), value, key);
});

test('kesalahan tidak membocorkan isi server', async () => {
  const broken = await call('POST', '/api/auth/login', '{rusak');
  assert.equal(broken.status, 400);
  assert.doesNotMatch(broken.text, /node_modules|at |\.js/);
  assert.equal((await call('GET', '/api/tidak-ada')).status, 404);
});

test('menebak sandi dikunci setelah 5 kali, dan jawabannya sama untuk akun yang tidak ada', async () => {
  const wrong = (username) => call('POST', '/api/auth/login', { username, password: 'TebakanSalah1' });
  const [real, ghost] = [await wrong('budi'), await wrong('hantu')];
  assert.deepEqual([real.status, real.json], [ghost.status, ghost.json]);
  for (let i = 0; i < 4; i++) await wrong('budi');
  assert.equal((await wrong('budi')).status, 429);
});
