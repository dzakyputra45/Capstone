// Alur blower ujung ke ujung: data ESP32 masuk lewat HTTP, lalu status dan perintah blower diperiksa.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './test-server.js';

let srv;
let owner;
before(async () => {
  srv = await startTestServer({ staff: ['budi'] });
  owner = await srv.login('owner');
  await srv.call('POST', '/api/command', { action: 'save_settings', upper: 30, lower: 26 }, owner);
});
after(() => srv.stop());

const send = (t, h = 60) => srv.call('POST', '/api/telemetry', { t, h });
const state = async () => (await srv.call('GET', '/api/state')).json;
const command = (action, extra = {}, token = owner) => srv.call('POST', '/api/command', { action, ...extra }, token);

test('otomatis: nyala di ambang atas, tetap di antaranya, mati di ambang bawah', async () => {
  await command('set_mode', { mode: 'auto' });
  assert.equal((await send(28)).json.fan, false);
  const hot = await send(30.4);
  assert.equal(hot.json.fan, true);
  assert.equal(hot.json.upperThreshold, 30);
  assert.equal((await send(28)).json.fan, true, 'di antara ambang, blower tetap menyala');
  assert.equal((await send(26)).json.fan, false);
  const s = await state();
  assert.equal(s.temperature, 26);
  assert.equal(s.espOnline, true);
  assert.equal(s.blowerStats.cyclesToday, 1);
});

test('salah baca 0°C diabaikan, tiga kali berturut-turut dianggap sensor gagal', async () => {
  await send(27);
  assert.equal((await send(0, 0)).json.status, 'reading_ignored');
  assert.equal((await state()).temperature, 27);
  await send(0, 0);
  assert.equal((await send(0, 0)).json.status, 'sensor_error_received');
  assert.equal((await state()).sensorOk, false);
  await send(27);
  assert.equal((await state()).sensorOk, true);
});

test('data dari ESP32 yang tidak masuk akal ditolak', async () => {
  assert.equal((await srv.call('POST', '/api/telemetry', { t: 'panas', h: 60 })).status, 400);
  assert.equal((await send(90)).status, 400);
});

test('manual: blower bisa dinyalakan dari web, dan ESP32 menerima perintahnya', async () => {
  await command('set_mode', { mode: 'manual' });
  const on = await command('toggle_fan');
  assert.equal(on.json.fan, true);
  assert.equal((await send(27)).json.fan, true);
  assert.equal((await command('toggle_fan')).json.fan, false);
});

test('timer: berjalan, menyalakan blower, lalu bisa dihentikan', async () => {
  const start = await command('start_timer', { timerType: 'once', timerOnHours: 1 });
  assert.equal(start.json.timerRunning, true);
  const s = await state();
  assert.equal(s.mode, 'timer');
  assert.equal(s.fanOn, true);
  assert.ok(s.timerRemainingSeconds > 3500);
  const stop = await command('stop_timer');
  assert.equal(stop.json.timerRunning, false);
  assert.equal((await state()).fanOn, false);
});

test('perintah tidak dikenal dan ambang yang tidak masuk akal ditolak', async () => {
  assert.equal((await command('meledak')).status, 400);
  assert.equal((await command('__proto__')).status, 400);
  assert.equal((await command('save_settings', { upper: 20, lower: 25 })).status, 400);
  const budi = await srv.login('budi');
  assert.equal((await command('save_settings', { upper: 31, lower: 27 }, budi)).status, 403);
  assert.equal((await command('set_mode', { mode: 'auto' }, budi)).status, 200);
});
