import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceTimer } from './timer.js';

const T0 = 1_000_000;
const make = (over = {}) => ({
  mode: 'timer', timerRunning: true, timerType: 'once', timerPhase: 'nyala',
  timerRemainingSeconds: 3600, timerTotalSeconds: 3600, timerOnHours: 1, timerOffHours: 2,
  timerSafety: true, timerSpeedMultiplier: 1, timerTickedAt: T0, ...over,
});
const sec = (n) => T0 + n * 1000;

test('menghitung mundur sesuai waktu yang berlalu dan menyalakan blower', () => {
  const t = make();
  assert.deepEqual(advanceTimer(t, sec(10), false), { fanOn: true });
  assert.equal(t.timerRemainingSeconds, 3590);
  assert.equal(t.timerTickedAt, sec(10));
});

test('timer sekali selesai: blower mati dan timer berhenti', () => {
  const t = make({ timerRemainingSeconds: 5 });
  assert.deepEqual(advanceTimer(t, sec(10), false), { fanOn: false });
  assert.equal(t.timerRunning, false);
  assert.equal(t.timerPhase, 'mati');
  assert.equal(t.timerRemainingSeconds, 0);
});

test('timer berulang: nyala lalu mati lalu nyala lagi', () => {
  const t = make({ timerType: 'cycle', timerRemainingSeconds: 5, timerOffHours: 1 });
  assert.deepEqual(advanceTimer(t, sec(10), false), { fanOn: false });
  assert.equal(t.timerPhase, 'mati');
  assert.equal(t.timerRemainingSeconds, 3600 - 5);
  t.timerRemainingSeconds = 5;
  assert.deepEqual(advanceTimer(t, sec(20), false), { fanOn: true });
  assert.equal(t.timerPhase, 'nyala');
  assert.equal(t.timerRemainingSeconds, 3600 - 5);
});

test('waktu yang melompat melewati beberapa fase tetap benar', () => {
  const t = make({ timerType: 'cycle', timerRemainingSeconds: 30, timerOnHours: 0.5, timerOffHours: 0.5, timerSpeedMultiplier: 60 });
  // 100 detik x60 = 6000 detik: sisa 30 + mati 1800 + nyala 1800 + mati 1800 = 5430, lalu nyala 570
  assert.deepEqual(advanceTimer(t, sec(100), false), { fanOn: true });
  assert.equal(t.timerPhase, 'nyala');
  assert.equal(t.timerRemainingSeconds, 1800 - 570);
});

test('saat fase mati, blower tetap menyala kalau terlalu panas dan pengaman aktif', () => {
  const t = make({ timerType: 'cycle', timerPhase: 'mati', timerRemainingSeconds: 100 });
  assert.deepEqual(advanceTimer(t, sec(10), true), { fanOn: true });
  t.timerSafety = false;
  assert.deepEqual(advanceTimer(t, sec(20), true), { fanOn: false });
});

test('selisih waktu dibatasi 2 menit agar tidak melompat setelah putus lama', () => {
  const t = make();
  advanceTimer(t, sec(3 * 3600), false);
  assert.equal(t.timerRemainingSeconds, 3600 - 120);
});

test('timer tidak berjalan atau bukan mode timer: tidak mengubah apa pun', () => {
  const idle = make({ timerRunning: false });
  assert.deepEqual(advanceTimer(idle, sec(10), false), { fanOn: null });
  assert.equal(idle.timerRemainingSeconds, 3600);
  const auto = make({ mode: 'auto' });
  assert.deepEqual(advanceTimer(auto, sec(10), false), { fanOn: null });
});
