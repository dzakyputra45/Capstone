// Laporan suhu harian dan bulanan dari rekap yang tersimpan.
import { zonedParts } from '../lib/clock.js';
import { ok } from '../lib/result.js';
import { dailyCsv, dailyReport, monthlyCsv, monthlyReport } from '../domain/reports.js';
import { db } from '../repositories/request-data.js';

/** Tahun dan bulan bawaan mengikuti zona waktu greenhouse. Sumber selain 'estimate' dianggap 'sensor'. */
function readQuery(query = {}) {
  const now = zonedParts();
  return {
    year: parseInt(query.year, 10) || now.year,
    month: parseInt(query.month, 10) || now.month,
    source: query.source === 'estimate' ? 'estimate' : 'sensor',
  };
}

export function getDaily(query) {
  const { year, month, source } = readQuery(query);
  return ok(dailyReport(db.dailyTelemetry, year, month, source));
}

export function getMonthly(query) {
  const { year, source } = readQuery(query);
  return ok(monthlyReport(db.dailyTelemetry, year, source));
}

/** Berkas CSV: { filename, content }. */
export function exportCsv(query = {}) {
  const { year, month, source } = readQuery(query);
  return query.mode === 'daily'
    ? dailyCsv(dailyReport(db.dailyTelemetry, year, month, source))
    : monthlyCsv(monthlyReport(db.dailyTelemetry, year, source), parseInt(query.month, 10) || null);
}
