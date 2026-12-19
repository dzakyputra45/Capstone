import test from 'node:test';
import assert from 'node:assert/strict';
import { monthlyReport, dailyReport, monthlyCsv, dailyCsv } from './reports.js';

const day = (date, avg, min, max, extra = {}) => ({
  date, count: 10, sumTemp: avg * 10, sumHum: 700, minTemp: min, maxTemp: max, heatSpikes: 0, ...extra,
});
const telemetry = {
  '2026-11-30': { date: '2026-11-30', count: 0, sumTemp: 0, sumHum: 0, minTemp: null, maxTemp: null, heatSpikes: 0 },
  '2026-12-08': day('2026-12-08', 26, 24, 28),
  '2026-12-12': day('2026-12-12', 30, 25, 33.9, { heatSpikes: 4 }),
};

test('laporan bulanan sensor hanya berisi bulan yang punya data', () => {
  const r = monthlyReport(telemetry, 2026, 'sensor');
  assert.deepEqual(r.months.map((m) => m.monthName), ['Desember']);
  assert.equal(r.months[0].avgTemp, 28);
  assert.match(r.months[0].notes, /^2 dari 31 hari tercatat/);
});

test('ringkasan bulanan sensor tidak memakai angka perkiraan', () => {
  const { summary } = monthlyReport(telemetry, 2026, 'sensor');
  assert.deepEqual(summary.hottestMonth, { month: 'Desember', maxTemp: 33.9 });
  assert.deepEqual(summary.coldestMonth, { month: 'Desember', minTemp: 24 });
  assert.deepEqual(summary.highRiskMonths, ['Desember']);
});

test('tanpa data sensor, laporan kosong dan ringkasan null', () => {
  const monthly = monthlyReport(telemetry, 2025, 'sensor');
  assert.deepEqual([monthly.months, monthly.summary], [[], null]);
  const daily = dailyReport(telemetry, 2026, 11, 'sensor');
  assert.deepEqual([daily.days, daily.summary], [[], null]);
});

test('laporan harian sensor hanya berisi hari yang tercatat', () => {
  const r = dailyReport(telemetry, 2026, 12, 'sensor');
  assert.deepEqual(r.days.map((d) => d.day), [8, 12]);
  assert.equal(r.summary.hottestDay.day, 12);
  assert.deepEqual([r.summary.safeDays, r.summary.cautionDays, r.summary.dangerDays], [1, 0, 1]);
});

test('perkiraan tidak dipengaruhi data sensor', () => {
  assert.deepEqual(monthlyReport(telemetry, 2026, 'estimate'), { ...monthlyReport({}, 2026, 'estimate') });
  assert.deepEqual(dailyReport(telemetry, 2026, 12, 'estimate'), dailyReport({}, 2026, 12, 'estimate'));
  assert.equal(monthlyReport({}, 2026, 'estimate').months.length, 12);
  assert.equal(dailyReport({}, 2026, 2, 'estimate').days.length, 28);
});

test('CSV hanya memuat satu sumber dan menyebutkannya', () => {
  const sensor = dailyCsv(dailyReport(telemetry, 2026, 12, 'sensor'));
  assert.match(sensor.content, /Sumber Data: Sensor/);
  assert.equal(sensor.content.match(/^2026-12-/gm).length, 2);
  assert.match(sensor.filename, /^Rekap_Harian_Sensor_Desember_2026\.csv$/);

  const estimate = monthlyCsv(monthlyReport(telemetry, 2026, 'estimate'));
  assert.match(estimate.content, /PERKIRAAN IKLIM, BUKAN HASIL PENGUKURAN SENSOR/);
  assert.match(estimate.filename, /Perkiraan/);
});

test('CSV bulanan bisa dibatasi satu bulan', () => {
  const csv = monthlyCsv(monthlyReport({}, 2026, 'estimate'), 3);
  assert.equal(csv.content.match(/^Maret,2026/gm).length, 1);
  assert.doesNotMatch(csv.content, /^April,/m);
});
