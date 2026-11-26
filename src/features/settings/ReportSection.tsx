import React, { useEffect, useState } from 'react';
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

interface ReportData {
  year: number;
  summary: {
    highRiskMonths: string[];
    cautionMonths: string[];
    hottestMonth: { month: string; maxTemp: number };
    coldestMonth: { month: string; minTemp: number };
    annualWarning: string;
  };
  months: MonthlyReportItem[];
}

interface ReportSectionProps {
  onBackToChart?: () => void;
}

export const ReportSection: React.FC<ReportSectionProps> = ({ onBackToChart }) => {
  const [year, setYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    fetch(`/api/reports/monthly?year=${year}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isMounted && data) {
          setReport(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [year]);

  const handleDownload = () => {
    const url = `/api/reports/export?year=${year}&month=${selectedMonth}`;
    window.open(url, '_blank');
  };

  const filteredMonths = report?.months
    ? selectedMonth === 'all'
      ? report.months
      : report.months.filter((m) => m.monthIndex.toString() === selectedMonth)
    : [];

  return (
    <div className={styles.container}>
      {/* Tombol Navigasi Kembali ke Grafik Tren 24 Jam */}
      {onBackToChart && (
        <div>
          <button
            className={styles.backLink}
            onClick={onBackToChart}
            title="Kembali ke grafik tren 24 jam di halaman utama"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            Kembali ke Grafik Tren 24 Jam
          </button>
        </div>
      )}

      {/* Header & Filter */}
      <div className={styles.headerRow}>
        <div className={styles.titleBox}>
          <h2>Rekapitulasi Suhu & Analisis Iklim Anggrek</h2>
          <p>Laporan berkala untuk evaluasi musim dan deteksi dini bulan kritis bagi tanaman anggrek.</p>
        </div>

        <div className={styles.actionsRow}>
          <select
            className={styles.selectInput}
            value={year}
            onChange={(e) => setYear(parseInt(e.target.value))}
          >
            <option value={2026}>Tahun 2026</option>
            <option value={2025}>Tahun 2025</option>
          </select>

          <select
            className={styles.selectInput}
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
          >
            <option value="all">Semua Bulan (1 Tahun Penuh)</option>
            {report?.months.map((m) => (
              <option key={m.monthIndex} value={m.monthIndex}>
                {m.monthName}
              </option>
            ))}
          </select>

          <button className={styles.downloadBtn} onClick={handleDownload}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="7 10 12 15 17 10" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="12" y1="15" x2="12" y2="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Download Rekap (Excel/CSV)
          </button>
        </div>
      </div>

      {/* Peringatan Bahaya Panas Tahunan */}
      {report?.summary && (
        <div className={styles.alertCard}>
          <div className={styles.alertIcon}>
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="12" y1="9" x2="12" y2="13" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="12" y1="17" x2="12.01" y2="17" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className={styles.alertContent}>
            <h4>Analisis Kewaspadaan Iklim Greenhouse ({year})</h4>
            <p>{report.summary.annualWarning}</p>
          </div>
        </div>
      )}

      {/* Ringkasan Angka Kunci */}
      {report && (
        <div className={styles.statsGrid}>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>Bulan Terpanas</span>
            <span className={styles.statValue}>{report.summary.hottestMonth.month}</span>
            <span className={styles.statSub}>Suhu puncak {report.summary.hottestMonth.maxTemp}°C</span>
          </div>

          <div className={styles.statCard}>
            <span className={styles.statLabel}>Bulan Tersejuk</span>
            <span className={styles.statValue}>{report.summary.coldestMonth.month}</span>
            <span className={styles.statSub}>Suhu terendah {report.summary.coldestMonth.minTemp}°C</span>
          </div>

          <div className={styles.statCard}>
            <span className={styles.statLabel}>Bulan Bahaya Panas</span>
            <span className={styles.statValue} style={{ color: 'var(--bad)' }}>
              {report.summary.highRiskMonths.join(', ') || '-'}
            </span>
            <span className={styles.statSub}>Perlu pengabutan & blower ekstra</span>
          </div>

          <div className={styles.statCard}>
            <span className={styles.statLabel}>Batas Aman Anggrek</span>
            <span className={styles.statValue} style={{ color: 'var(--ok)' }}>20°C - 30°C</span>
            <span className={styles.statSub}>Kelembapan optimal 60% - 80%</span>
          </div>
        </div>
      )}

      {/* Tabel Rinci Rekap Bulanan */}
      <div className={styles.tableWrap}>
        <table className={styles.reportTable}>
          <thead>
            <tr>
              <th>Bulan</th>
              <th>Suhu Rata-rata</th>
              <th>Suhu Maks</th>
              <th>Suhu Min</th>
              <th>Kelembapan Rata-rata</th>
              <th>Lonjakan Panas (&gt;30°C)</th>
              <th>Status Risiko</th>
              <th>Rekomendasi Agronomi Anggrek</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '24px' }}>
                  Memuat data rekapitulasi...
                </td>
              </tr>
            ) : filteredMonths.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '24px' }}>
                  Tidak ada data untuk periode ini.
                </td>
              </tr>
            ) : (
              filteredMonths.map((m) => (
                <tr key={m.monthIndex}>
                  <td><strong>{m.monthName}</strong></td>
                  <td>{m.avgTemp.toFixed(1)}°C</td>
                  <td style={{ color: m.maxTemp >= 32 ? 'var(--bad)' : 'inherit', fontWeight: 600 }}>
                    {m.maxTemp.toFixed(1)}°C
                  </td>
                  <td>{m.minTemp.toFixed(1)}°C</td>
                  <td>{m.avgHumidity}%</td>
                  <td>{m.heatSpikes} kali</td>
                  <td>
                    <span
                      className={`${styles.badge} ${
                        m.riskLevel === 'Bahaya'
                          ? styles.badgeBahaya
                          : m.riskLevel === 'Waspada'
                          ? styles.badgeWaspada
                          : styles.badgeAman
                      }`}
                    >
                      {m.riskLevel}
                    </span>
                  </td>
                  <td className={styles.notesCell}>{m.notes}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
