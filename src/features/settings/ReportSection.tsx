import React, { useEffect, useState } from 'react';
import { authFetch } from '../../lib/api';
import styles from './ReportSection.module.css';

interface MonthlyReportItem {
  monthIndex: number;
  monthName: string;
  year: number;
  avgTemp: number;
  maxTemp: number;
  minTemp: number;
  avgHumidity: number;
  heatSpikes: number;
  riskLevel: 'Aman' | 'Waspada' | 'Bahaya';
  notes: string;
}

interface MonthlyReportData {
  source: Source;
  year: number;
  summary: {
    highRiskMonths: string[];
    hottestMonth: { month: string; maxTemp: number };
    coldestMonth: { month: string; minTemp: number };
  } | null;
  months: MonthlyReportItem[];
}

interface DailyReportItem {
  day: number;
  date: string;
  dayName: string;
  avgTemp: number;
  maxTemp: number;
  minTemp: number;
  avgHumidity: number;
  heatSpikes: number;
  riskLevel: 'Aman' | 'Waspada' | 'Bahaya';
  notes: string;
}

interface DailyReportData {
  source: Source;
  year: number;
  month: number;
  monthName: string;
  summary: {
    avgTemp: number;
    hottestDay: { day: number; date: string; maxTemp: number };
    coldestDay: { day: number; date: string; minTemp: number };
    dangerDays: number;
    cautionDays: number;
    safeDays: number;
  } | null;
  days: DailyReportItem[];
}

interface ReportSectionProps {
  onBackToChart?: () => void;
}

type ViewMode = 'monthly' | 'daily';
type Source = 'sensor' | 'estimate';
type RiskFilter = 'all' | 'Aman' | 'Waspada' | 'Bahaya';

const LOAD_ERROR = 'Gagal memuat laporan. Periksa koneksi ke server, lalu muat ulang halaman.';

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = [CURRENT_YEAR, CURRENT_YEAR - 1];

const MONTH_OPTIONS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export const ReportSection: React.FC<ReportSectionProps> = ({ onBackToChart }) => {
  const [viewMode, setViewMode] = useState<ViewMode>('monthly');
  const [source, setSource] = useState<Source>('sensor');
  const [year, setYear] = useState<number>(() => new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [dailyMonth, setDailyMonth] = useState<number>(() => new Date().getMonth() + 1);
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('all');

  const [loadedReport, setReport] = useState<MonthlyReportData | null>(null);
  const [loadedDailyReport, setDailyReport] = useState<DailyReportData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // Abaikan hasil pilihan sebelumnya, supaya perkiraan tidak pernah tampil sebagai data sensor
  const report = loadedReport?.source === source && loadedReport.year === year ? loadedReport : null;
  const dailyReport =
    loadedDailyReport?.source === source &&
    loadedDailyReport.year === year &&
    loadedDailyReport.month === dailyMonth
      ? loadedDailyReport
      : null;

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();

    const load = async () => {
      try {
        if (viewMode === 'monthly') {
          const res = await authFetch(`/api/reports/monthly?year=${year}&source=${source}`, { signal: controller.signal });
          const data = res.ok ? await res.json() : null;
          if (isMounted && data) setReport(data);
        } else {
          const res = await authFetch(`/api/reports/daily?year=${year}&month=${dailyMonth}&source=${source}`, { signal: controller.signal });
          const data = res.ok ? await res.json() : null;
          if (isMounted && data) setDailyReport(data);
        }
      } catch {
        // Ignore abort / network error
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    load();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [viewMode, source, year, dailyMonth]);

  const handleSwitchMode = (mode: ViewMode) => {
    if (mode === viewMode) return;
    setLoading(true);
    setRiskFilter('all');
    if (mode === 'daily' && selectedMonth !== 'all') {
      setDailyMonth(parseInt(selectedMonth, 10));
    }
    setViewMode(mode);
  };

  const handleSourceChange = (next: Source) => {
    if (next === source) return;
    setLoading(true);
    setRiskFilter('all');
    setSource(next);
  };

  const handleOpenMonthDaily = (monthIndex: number) => {
    setLoading(true);
    setRiskFilter('all');
    setDailyMonth(monthIndex);
    setViewMode('daily');
  };

  const handleYearChange = (newYear: number) => {
    setLoading(true);
    setYear(newYear);
  };

  const handleDailyMonthChange = (newMonth: number) => {
    setLoading(true);
    setRiskFilter('all');
    setDailyMonth(newMonth);
  };

  const handleDownload = async () => {
    const url =
      viewMode === 'daily'
        ? `/api/reports/export?mode=daily&year=${year}&month=${dailyMonth}&source=${source}`
        : `/api/reports/export?mode=monthly&year=${year}&month=${selectedMonth}&source=${source}`;
    try {
      const res = await authFetch(url);
      if (!res.ok) return;
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download =
        res.headers.get('Content-Disposition')?.match(/filename="(.+)"/)?.[1] ?? 'Rekap_Suhu.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch {
      // Ignore network errors
    }
  };

  const filteredMonths = report?.months
    ? selectedMonth === 'all'
      ? report.months
      : report.months.filter((m) => m.monthIndex.toString() === selectedMonth)
    : [];

  const filteredDays = dailyReport?.days
    ? riskFilter === 'all'
      ? dailyReport.days
      : dailyReport.days.filter((d) => d.riskLevel === riskFilter)
    : [];

  const renderBadge = (risk: 'Aman' | 'Waspada' | 'Bahaya') => (
    <span
      className={`${styles.badge} ${
        risk === 'Bahaya'
          ? styles.badgeBahaya
          : risk === 'Waspada'
          ? styles.badgeWaspada
          : styles.badgeAman
      }`}
    >
      {risk}
    </span>
  );

  // Position of temperature range bar (18°C to 38°C scale)
  const getRangeStyle = (min: number, max: number) => {
    const scaleMin = 18;
    const scaleMax = 38;
    const left = Math.max(0, Math.min(100, ((min - scaleMin) / (scaleMax - scaleMin)) * 100));
    const right = Math.max(0, Math.min(100, ((max - scaleMin) / (scaleMax - scaleMin)) * 100));
    return { left: `${left}%`, width: `${Math.max(8, right - left)}%` };
  };

  return (
    <div className={styles.container}>
      {/* Top Bar: Back Link & Segmented View Switch */}
      <div className={styles.topBar}>
        {onBackToChart ? (
          <button
            className={styles.backLink}
            onClick={onBackToChart}
            title="Kembali ke grafik tren 24 jam di halaman utama"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            Kembali ke Grafik Tren
          </button>
        ) : (
          <div />
        )}

        <div className={styles.segmented} role="tablist" aria-label="Mode Tampilan Laporan">
          <button
            role="tab"
            aria-selected={viewMode === 'monthly'}
            className={`${styles.segBtn} ${viewMode === 'monthly' ? styles.segActive : ''}`}
            onClick={() => handleSwitchMode('monthly')}
          >
            Rekap Bulanan
          </button>
          <button
            role="tab"
            aria-selected={viewMode === 'daily'}
            className={`${styles.segBtn} ${viewMode === 'daily' ? styles.segActive : ''}`}
            onClick={() => handleSwitchMode('daily')}
          >
            Rekap Harian
          </button>
        </div>
      </div>

      {/* Header & Filter */}
      <div className={styles.headerRow}>
        <div className={styles.titleBox}>
          <h2>
            {viewMode === 'monthly'
              ? 'Rekapitulasi Suhu & Iklim Tahunan'
              : `Rekap Suhu Harian — ${MONTH_OPTIONS[dailyMonth - 1]} ${year}`}
          </h2>
          <p>
            {viewMode === 'monthly'
              ? 'Evaluasi pola suhu bulanan dan deteksi dini periode kritis anggrek.'
              : 'Pantau suhu minimum, rata-rata, dan maksimum setiap hari dalam satu bulan.'}
          </p>
        </div>

        <div className={styles.actionsRow}>
          <select
            className={styles.selectInput}
            value={year}
            onChange={(e) => handleYearChange(parseInt(e.target.value, 10))}
            aria-label="Pilih Tahun"
          >
            {YEAR_OPTIONS.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>

          {viewMode === 'monthly' ? (
            <select
              className={styles.selectInput}
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Filter Bulan"
            >
              <option value="all">Semua Bulan</option>
              {MONTH_OPTIONS.map((name, idx) => (
                <option key={idx + 1} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
          ) : (
            <select
              className={styles.selectInput}
              value={dailyMonth}
              onChange={(e) => handleDailyMonthChange(parseInt(e.target.value, 10))}
              aria-label="Pilih Bulan Harian"
            >
              {MONTH_OPTIONS.map((name, idx) => (
                <option key={idx + 1} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
          )}

          <button className={styles.downloadBtn} onClick={handleDownload}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="7 10 12 15 17 10" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="12" y1="15" x2="12" y2="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Unduh CSV
          </button>
        </div>
      </div>

      {/* Sumber data: hasil sensor dan perkiraan tidak pernah ditampilkan bersamaan */}
      <div className={styles.filterBar}>
        <span className={styles.filterLabel}>Sumber Data:</span>
        <div className={styles.filterPills}>
          {([['sensor', 'Data Sensor'], ['estimate', 'Perkiraan Iklim']] as [Source, string][]).map(([key, label]) => (
            <button
              key={key}
              className={`${styles.filterPill} ${source === key ? styles.filterPillActive : ''}`}
              aria-pressed={source === key}
              onClick={() => handleSourceChange(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {source === 'estimate' && (
        <div className={styles.estimateNotice}>
          <strong>Ini perkiraan, bukan hasil sensor.</strong> Angka dibuat dari pola iklim umum sebagai gambaran,
          jadi tidak bisa dipakai sebagai bukti kondisi greenhouse.
        </div>
      )}

      {/* ── MODE BULANAN ─────────────────────────────────────── */}
      {viewMode === 'monthly' && (
        <>
          {source === 'sensor' && !!report?.summary?.highRiskMonths.length && (
            <div className={styles.alertCard}>
              <div className={styles.alertIcon}>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" strokeLinecap="round" strokeLinejoin="round" />
                  <line x1="12" y1="9" x2="12" y2="13" strokeLinecap="round" strokeLinejoin="round" />
                  <line x1="12" y1="17" x2="12.01" y2="17" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className={styles.alertContent}>
                <h4>Suhu Berbahaya Tercatat ({year})</h4>
                <p>
                  Sensor mencatat suhu di atas batas aman anggrek pada bulan {report.summary.highRiskMonths.join(', ')}.
                </p>
              </div>
            </div>
          )}

          {source === 'sensor' && report?.summary && (
            <div className={styles.statsGrid}>
              <div className={styles.statCard}>
                <span className={styles.statLabel}>Bulan Terpanas</span>
                <span className={styles.statValue}>{report.summary.hottestMonth.month}</span>
                <span className={styles.statSub}>Puncak {report.summary.hottestMonth.maxTemp}°C</span>
              </div>

              <div className={styles.statCard}>
                <span className={styles.statLabel}>Bulan Tersejuk</span>
                <span className={styles.statValue}>{report.summary.coldestMonth.month}</span>
                <span className={styles.statSub}>Terendah {report.summary.coldestMonth.minTemp}°C</span>
              </div>

              <div className={styles.statCard}>
                <span className={styles.statLabel}>Periode Kritis</span>
                <span className={styles.statValue} style={{ color: 'var(--bad)' }}>
                  {report.summary.highRiskMonths.join(', ') || '-'}
                </span>
                <span className={styles.statSub}>Perlu pengabutan & blower ekstra</span>
              </div>

              <div className={styles.statCard}>
                <span className={styles.statLabel}>Batas Aman Anggrek</span>
                <span className={styles.statValue} style={{ color: 'var(--ok)' }}>20°C – 30°C</span>
                <span className={styles.statSub}>Kelembapan ideal 50% – 80%</span>
              </div>
            </div>
          )}

          <div className={styles.tableWrap}>
            <table className={styles.reportTable}>
              <thead>
                <tr>
                  <th>Bulan</th>
                  <th>Rata-rata</th>
                  <th>Maks</th>
                  <th>Min</th>
                  <th>Kelembapan</th>
                  <th>Lonjakan (&gt;30°C)</th>
                  <th>Status</th>
                  <th>Catatan</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} className={styles.emptyCell}>
                      Memuat data rekapitulasi...
                    </td>
                  </tr>
                ) : filteredMonths.length === 0 ? (
                  <tr>
                    <td colSpan={9} className={styles.emptyCell}>
                      {report ? 'Belum ada data sensor untuk periode ini.' : LOAD_ERROR}
                    </td>
                  </tr>
                ) : (
                  filteredMonths.map((m) => (
                    <tr
                      key={m.monthIndex}
                      className={styles.clickableRow}
                      onClick={() => handleOpenMonthDaily(m.monthIndex)}
                      title={`Lihat rincian harian bulan ${m.monthName}`}
                    >
                      <td><strong>{m.monthName}</strong></td>
                      <td>{m.avgTemp.toFixed(1)}°C</td>
                      <td style={{ color: m.maxTemp >= 32 ? 'var(--bad)' : 'inherit', fontWeight: 600 }}>
                        {m.maxTemp.toFixed(1)}°C
                      </td>
                      <td>{m.minTemp.toFixed(1)}°C</td>
                      <td>{m.avgHumidity}%</td>
                      <td>{m.heatSpikes}×</td>
                      <td>{renderBadge(m.riskLevel)}</td>
                      <td className={styles.notesCell}>{m.notes}</td>
                      <td className={styles.detailActionCell}>
                        <span className={styles.detailHint}>Harian →</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ── MODE HARIAN ──────────────────────────────────────── */}
      {viewMode === 'daily' && (
        <>
          {source === 'sensor' && dailyReport?.summary && (
            <div className={styles.statsGrid}>
              <div className={styles.statCard}>
                <span className={styles.statLabel}>Rata-rata Bulan Ini</span>
                <span className={styles.statValue}>{dailyReport.summary.avgTemp.toFixed(1)}°C</span>
                <span className={styles.statSub}>{dailyReport.days.length} hari tercatat</span>
              </div>

              <div className={styles.statCard}>
                <span className={styles.statLabel}>Hari Terpanas</span>
                <span className={styles.statValue} style={{ color: 'var(--bad)' }}>
                  Tgl {dailyReport.summary.hottestDay.day}
                </span>
                <span className={styles.statSub}>Puncak {dailyReport.summary.hottestDay.maxTemp.toFixed(1)}°C</span>
              </div>

              <div className={styles.statCard}>
                <span className={styles.statLabel}>Hari Tersejuk</span>
                <span className={styles.statValue} style={{ color: 'var(--cold)' }}>
                  Tgl {dailyReport.summary.coldestDay.day}
                </span>
                <span className={styles.statSub}>Terendah {dailyReport.summary.coldestDay.minTemp.toFixed(1)}°C</span>
              </div>

              <div className={styles.statCard}>
                <span className={styles.statLabel}>Sebaran Kondisi</span>
                <div className={styles.distRow}>
                  <span className={styles.distOk}>{dailyReport.summary.safeDays} Aman</span>
                  <span className={styles.distWarn}>{dailyReport.summary.cautionDays} Waspada</span>
                  <span className={styles.distBad}>{dailyReport.summary.dangerDays} Bahaya</span>
                </div>
                <span className={styles.statSub}>Batas aman anggrek ≤ 30°C</span>
              </div>
            </div>
          )}

          {/* Filter status ringkas */}
          <div className={styles.filterBar}>
            <span className={styles.filterLabel}>Filter Kondisi:</span>
            <div className={styles.filterPills}>
              {(['all', 'Aman', 'Waspada', 'Bahaya'] as RiskFilter[]).map((key) => (
                <button
                  key={key}
                  className={`${styles.filterPill} ${riskFilter === key ? styles.filterPillActive : ''}`}
                  onClick={() => setRiskFilter(key)}
                >
                  {key === 'all' ? 'Semua Hari' : key}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.reportTable}>
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Rata-rata</th>
                  <th>Rentang Suhu (Min – Maks)</th>
                  <th>Kelembapan</th>
                  <th>Status</th>
                  <th>Catatan</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className={styles.emptyCell}>
                      Memuat data harian...
                    </td>
                  </tr>
                ) : filteredDays.length === 0 ? (
                  <tr>
                    <td colSpan={6} className={styles.emptyCell}>
                      {!dailyReport
                        ? LOAD_ERROR
                        : dailyReport.days.length
                        ? 'Tidak ada hari dengan status tersebut.'
                        : 'Belum ada data sensor untuk bulan ini.'}
                    </td>
                  </tr>
                ) : (
                  filteredDays.map((d) => {
                    const rangeStyle = getRangeStyle(d.minTemp, d.maxTemp);
                    return (
                      <tr key={d.date}>
                        <td>
                          <div className={styles.dateCell}>
                            <strong>{d.day} {MONTH_OPTIONS[dailyMonth - 1].slice(0, 3)}</strong>
                            <span className={styles.daySub}>{d.dayName}</span>
                          </div>
                        </td>
                        <td className={styles.tempAvg}>{d.avgTemp.toFixed(1)}°C</td>
                        <td>
                          <div className={styles.rangeWrap}>
                            <span className={styles.rangeNum}>{d.minTemp.toFixed(1)}°</span>
                            <div className={styles.rangeTrack}>
                              <div
                                className={`${styles.rangeFill} ${
                                  d.riskLevel === 'Bahaya'
                                    ? styles.rangeBad
                                    : d.riskLevel === 'Waspada'
                                    ? styles.rangeWarn
                                    : styles.rangeOk
                                }`}
                                style={rangeStyle}
                              />
                            </div>
                            <span
                              className={styles.rangeNum}
                              style={{ color: d.maxTemp >= 32.5 ? 'var(--bad)' : 'var(--ink)', fontWeight: 700 }}
                            >
                              {d.maxTemp.toFixed(1)}°
                            </span>
                          </div>
                        </td>
                        <td>{d.avgHumidity}%</td>
                        <td>{renderBadge(d.riskLevel)}</td>
                        <td className={styles.notesCell}>{d.notes}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
