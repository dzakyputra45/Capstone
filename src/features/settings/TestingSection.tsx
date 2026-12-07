import React, { useState } from 'react';
import { thresholdSchema, timerSchema, telemetryReadingSchema } from '../../lib/schemas';
import { getVerdict } from '../dashboard/state/rules';
import { authFetch, getAuthToken } from '../../lib/api';
import styles from './TestingSection.module.css';

type CheckStatus = 'idle' | 'pass' | 'warn' | 'fail';

interface CheckResult {
  id: string;
  name: string;
  status: CheckStatus;
  detail: string;
  fixHint?: string;
  latencyMs?: number;
}

const INITIAL_CHECKS: CheckResult[] = [
  { id: 'api', name: '1. Koneksi Server Backend (/api/state)', status: 'idle', detail: 'Belum diuji.' },
  { id: 'ws', name: '2. Koneksi Real-Time WebSocket (/ws)', status: 'idle', detail: 'Belum diuji.' },
  { id: 'esp', name: '3. Status Perangkat & Sensor ESP32', status: 'idle', detail: 'Belum diuji.' },
  { id: 'telegram', name: '4. Bot Telegram & Akun Penerima', status: 'idle', detail: 'Belum diuji.' },
  { id: 'reports', name: '5. Endpoint Laporan Bulanan & Harian', status: 'idle', detail: 'Belum diuji.' },
  { id: 'rules', name: '6. Validasi Skema & Aturan Logika', status: 'idle', detail: 'Belum diuji.' },
  { id: 'storage', name: '7. Integritas Sesi & Penyimpanan Lokal', status: 'idle', detail: 'Belum diuji.' },
];

export const TestingSection: React.FC = () => {
  const [checks, setChecks] = useState<CheckResult[]>(INITIAL_CHECKS);
  const [running, setRunning] = useState(false);
  const [simLoading, setSimLoading] = useState(false);
  const [simMsg, setSimMsg] = useState<{ text: string; isError: boolean } | null>(null);

  const runAllDiagnostics = async () => {
    setRunning(true);
    const results: CheckResult[] = [];

    // 1. Backend REST API (/api/state) + 3. ESP32 status
    let stateData: any = null;
    {
      const t0 = performance.now();
      try {
        const res = await fetch('/api/state');
        const ms = Math.round(performance.now() - t0);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        stateData = await res.json();
        results.push({
          id: 'api',
          name: '1. Koneksi Server Backend (/api/state)',
          status: 'pass',
          detail: `Server merespons normal (Mode: ${stateData.mode}, Blower: ${stateData.fanOn ? 'ON' : 'OFF'}).`,
          latencyMs: ms,
        });
      } catch (err: any) {
        results.push({
          id: 'api',
          name: '1. Koneksi Server Backend (/api/state)',
          status: 'fail',
          detail: `Tidak dapat menghubungi server backend (${err.message}).`,
          fixHint: 'Jalankan server backend dengan perintah "node server/index.js" di folder server.',
        });
      }
    }

    // 2. WebSocket (/ws)
    {
      const t0 = performance.now();
      const wsResult = await new Promise<CheckResult>((resolve) => {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const token = getAuthToken();
        const wsUrl = `${proto}//${window.location.host}/ws${token ? `?token=${encodeURIComponent(token)}` : ''}`;
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve({
              id: 'ws',
              name: '2. Koneksi Real-Time WebSocket (/ws)',
              status: 'fail',
              detail: 'Koneksi WebSocket timeout (> 3 detik).',
              fixHint: 'Pastikan server backend aktif dan proxy /ws di vite.config.ts berjalan.',
            });
          }
        }, 3000);

        try {
          const ws = new WebSocket(wsUrl);
          ws.onopen = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            const ms = Math.round(performance.now() - t0);
            ws.close();
            resolve({
              id: 'ws',
              name: '2. Koneksi Real-Time WebSocket (/ws)',
              status: 'pass',
              detail: 'WebSocket terhubung dan siap menerima pembaruan live.',
              latencyMs: ms,
            });
          };
          ws.onerror = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve({
              id: 'ws',
              name: '2. Koneksi Real-Time WebSocket (/ws)',
              status: 'fail',
              detail: 'Gagal membuka koneksi WebSocket.',
              fixHint: 'Periksa apakah server backend port 3001 menyala.',
            });
          };
        } catch {
          clearTimeout(timer);
          resolve({
            id: 'ws',
            name: '2. Koneksi Real-Time WebSocket (/ws)',
            status: 'fail',
            detail: 'Browser gagal menginisialisasi WebSocket.',
          });
        }
      });
      results.push(wsResult);
    }

    // 3. Status Perangkat & Sensor ESP32
    if (!stateData) {
      results.push({
        id: 'esp',
        name: '3. Status Perangkat & Sensor ESP32',
        status: 'warn',
        detail: 'Tidak dapat memeriksa ESP32 karena server backend belum aktif.',
      });
    } else if (!stateData.espOnline) {
      results.push({
        id: 'esp',
        name: '3. Status Perangkat & Sensor ESP32',
        status: 'warn',
        detail: 'ESP32 belum mengirim data telemetri (status offline).',
        fixHint: 'Cek koneksi Wi-Fi ESP32 atau gunakan Simulator di bawah untuk menguji alur data.',
      });
    } else if (!stateData.sensorOk || stateData.temperature === null) {
      results.push({
        id: 'esp',
        name: '3. Status Perangkat & Sensor ESP32',
        status: 'fail',
        detail: 'ESP32 terhubung, tetapi pembacaan sensor DHT11 gagal / NaN.',
        fixHint: 'Periksa kabel pin data sensor DHT11 pada ESP32.',
      });
    } else {
      results.push({
        id: 'esp',
        name: '3. Status Perangkat & Sensor ESP32',
        status: 'pass',
        detail: `ESP32 online & sensor terbaca normal (${stateData.temperature}°C, ${stateData.humidity}% RH).`,
      });
    }

    // 4. Bot Telegram & Akun Penerima
    {
      const t0 = performance.now();
      try {
        const [cfgRes, verifyRes] = await Promise.all([
          authFetch('/api/telegram'),
          authFetch('/api/telegram/verify'),
        ]);
        const ms = Math.round(performance.now() - t0);
        const cfg = cfgRes.ok ? await cfgRes.json() : null;
        const ver = verifyRes.ok ? await verifyRes.json() : null;

        if (!cfg || !cfg.hasToken) {
          results.push({
            id: 'telegram',
            name: '4. Bot Telegram & Akun Penerima',
            status: 'warn',
            detail: 'Bot Token Telegram belum dikonfigurasi.',
            fixHint: 'Buka menu Notifikasi Pribadi untuk memasukkan Bot Token dari @BotFather.',
            latencyMs: ms,
          });
        } else if (!ver || !ver.ok) {
          results.push({
            id: 'telegram',
            name: '4. Bot Telegram & Akun Penerima',
            status: 'fail',
            detail: `Bot Token gagal terhubung ke Telegram: ${ver?.error || 'Tidak diketahui'}.`,
            fixHint: 'Periksa kembali Bot Token dan koneksi internet server.',
            latencyMs: ms,
          });
        } else if (!cfg.recipients || cfg.recipients.length === 0) {
          results.push({
            id: 'telegram',
            name: '4. Bot Telegram & Akun Penerima',
            status: 'warn',
            detail: `Bot @${ver.username} valid, tetapi belum ada Chat ID penerima yang terdaftar.`,
            fixHint: 'Tambahkan minimal 1 Chat ID di menu Notifikasi Pribadi.',
            latencyMs: ms,
          });
        } else if (!cfg.enabled) {
          results.push({
            id: 'telegram',
            name: '4. Bot Telegram & Akun Penerima',
            status: 'warn',
            detail: `Bot @${ver.username} & ${cfg.recipients.length} akun siap, tetapi sakelar Notifikasi Telegram masih nonaktif.`,
            fixHint: 'Aktifkan "Aktifkan Notifikasi Telegram" di menu Notifikasi Pribadi.',
            latencyMs: ms,
          });
        } else {
          results.push({
            id: 'telegram',
            name: '4. Bot Telegram & Akun Penerima',
            status: 'pass',
            detail: `Bot @${ver.username} aktif dan terhubung ke ${cfg.recipients.length} akun Telegram.`,
            latencyMs: ms,
          });
        }
      } catch (err: any) {
        results.push({
          id: 'telegram',
          name: '4. Bot Telegram & Akun Penerima',
          status: 'fail',
          detail: `Gagal memeriksa konfigurasi Telegram (${err.message}).`,
        });
      }
    }

    // 5. Endpoint Laporan Bulanan & Harian
    {
      const t0 = performance.now();
      try {
        const now = new Date();
        const [mRes, dRes] = await Promise.all([
          authFetch(`/api/reports/monthly?year=${now.getFullYear()}`),
          authFetch(`/api/reports/daily?year=${now.getFullYear()}&month=${now.getMonth() + 1}`),
        ]);
        const ms = Math.round(performance.now() - t0);
        if (!mRes.ok || !dRes.ok) throw new Error('Salah satu endpoint laporan gagal');
        const mJson = await mRes.json();
        const dJson = await dRes.json();
        results.push({
          id: 'reports',
          name: '5. Endpoint Laporan Bulanan & Harian',
          status: 'pass',
          detail: `Tersedia ${mJson.months?.length || 0} bulan & ${dJson.days?.length || 0} data harian.`,
          latencyMs: ms,
        });
      } catch (err: any) {
        results.push({
          id: 'reports',
          name: '5. Endpoint Laporan Bulanan & Harian',
          status: 'fail',
          detail: `Endpoint laporan bermasalah (${err.message}).`,
          fixHint: 'Pastikan server/index.js terbaru sudah dijalankan.',
        });
      }
    }

    // 6. Validasi Skema & Aturan Logika
    {
      try {
        const thOk = thresholdSchema.safeParse({ upper: 30, lower: 25 }).success;
        const thBad = !thresholdSchema.safeParse({ upper: 26, lower: 25 }).success;
        const tmOk = timerSchema.safeParse({ type: 'once', onDuration: 1, safe: true }).success;
        const telOk = telemetryReadingSchema.safeParse({ t: 28.5, h: 65 }).success;
        const verdict = getVerdict({
          temperature: 34,
          humidity: 55,
          sensorOk: true,
          fanOn: true,
          espOnline: true,
          upperThreshold: 30,
          lowerThreshold: 25,
        });

        if (thOk && thBad && tmOk && telOk && verdict.includes('Panas')) {
          results.push({
            id: 'rules',
            name: '6. Validasi Skema & Aturan Logika',
            status: 'pass',
            detail: 'Semua skema validasi (threshold, timer, telemetri) dan aturan status bekerja sesuai.',
          });
        } else {
          results.push({
            id: 'rules',
            name: '6. Validasi Skema & Aturan Logika',
            status: 'fail',
            detail: 'Ada ketidaksesuaian pada hasil validasi aturan logika.',
            fixHint: 'Periksa src/lib/schemas.ts dan src/features/dashboard/state/rules.ts.',
          });
        }
      } catch (err: any) {
        results.push({
          id: 'rules',
          name: '6. Validasi Skema & Aturan Logika',
          status: 'fail',
          detail: `Error saat menjalankan uji logika: ${err.message}`,
        });
      }
    }

    // 7. Integritas Sesi & Penyimpanan Lokal
    {
      try {
        const sess = JSON.parse(localStorage.getItem('aa_session') || 'null');
        if (sess?.token && sess?.user?.email) {
          results.push({
            id: 'storage',
            name: '7. Integritas Sesi & Penyimpanan Lokal',
            status: 'pass',
            detail: `Sesi aktif (${sess.user.name} • ${sess.user.role}) dengan token server terverifikasi.`,
          });
        } else {
          results.push({
            id: 'storage',
            name: '7. Integritas Sesi & Penyimpanan Lokal',
            status: 'warn',
            detail: 'Token sesi di localStorage tidak lengkap.',
            fixHint: 'Coba keluar lalu masuk ulang ke akun.',
          });
        }
      } catch {
        results.push({
          id: 'storage',
          name: '7. Integritas Sesi & Penyimpanan Lokal',
          status: 'fail',
          detail: 'Data localStorage rusak (JSON tidak valid).',
          fixHint: 'Bersihkan penyimpanan situs di browser lalu login ulang.',
        });
      }
    }

    setChecks(results);
    setRunning(false);
  };

  const triggerSimulation = async (payload: { t?: number; h?: number; sensorOk?: boolean }, label: string) => {
    setSimLoading(true);
    setSimMsg(null);
    try {
      const res = await fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setSimMsg({
        text: `Simulasi "${label}" terkirim! Status blower saat ini: ${data.fan ? 'ON' : 'OFF'} (Mode: ${data.mode}).`,
        isError: false,
      });
    } catch (err: any) {
      setSimMsg({
        text: `Gagal mengirim simulasi: ${err.message}. Pastikan server backend aktif.`,
        isError: true,
      });
    } finally {
      setSimLoading(false);
    }
  };

  const passCount = checks.filter((c) => c.status === 'pass').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;
  const failCount = checks.filter((c) => c.status === 'fail').length;

  return (
    <div className={styles.container}>
      <div className={styles.headerRow}>
        <div className={styles.titleBox}>
          <h2>Mode Testing & Diagnostik Sistem</h2>
          <p>Uji seluruh fungsi aplikasi untuk mengetahui bagian mana yang bermasalah atau perlu diperbaiki.</p>
        </div>

        <button className={styles.runBtn} onClick={runAllDiagnostics} disabled={running}>
          {running ? 'Menguji Sistem...' : 'Jalankan Semua Tes'}
        </button>
      </div>

      {/* Ringkasan Hasil */}
      <div className={styles.summaryGrid}>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>Fungsi Normal</span>
          <span className={styles.summaryVal} style={{ color: 'var(--ok)' }}>{passCount}</span>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>Perlu Perhatian</span>
          <span className={styles.summaryVal} style={{ color: 'var(--hot)' }}>{warnCount}</span>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>Gagal / Perlu Perbaikan</span>
          <span className={styles.summaryVal} style={{ color: 'var(--bad)' }}>{failCount}</span>
        </div>
      </div>

      {/* Daftar Hasil Pemeriksaan */}
      <div className={styles.checkList}>
        {checks.map((c) => (
          <div key={c.id} className={styles.checkCard}>
            <div className={styles.checkTop}>
              <span className={styles.checkTitle}>{c.name}</span>
              <div className={styles.checkRight}>
                {typeof c.latencyMs === 'number' && (
                  <span className={styles.latency}>{c.latencyMs} ms</span>
                )}
                <span
                  className={`${styles.badge} ${
                    c.status === 'pass'
                      ? styles.badgePass
                      : c.status === 'warn'
                      ? styles.badgeWarn
                      : c.status === 'fail'
                      ? styles.badgeFail
                      : styles.badgeIdle
                  }`}
                >
                  {c.status === 'pass'
                    ? 'LOLOS'
                    : c.status === 'warn'
                    ? 'PERINGATAN'
                    : c.status === 'fail'
                    ? 'GAGAL'
                    : 'SIAP UJI'}
                </span>
              </div>
            </div>
            <div className={styles.checkDetail}>{c.detail}</div>
            {c.fixHint && (
              <div className={styles.fixHint}>
                <strong>Saran Perbaikan:</strong> {c.fixHint}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Simulator Kondisi Greenhouse */}
      <div className={styles.simBox}>
        <div className={styles.simHeader}>
          <h3>Simulator Kondisi Sensor (Uji End-to-End)</h3>
          <p>Kirim data telemetri uji coba tanpa perangkat ESP32 untuk menguji grafik, status blower otomatis, dan notifikasi.</p>
        </div>

        <div className={styles.simActions}>
          <button
            type="button"
            className={styles.simBtn}
            disabled={simLoading}
            onClick={() => triggerSimulation({ t: 27.5, h: 70 }, 'Normal 27.5°C')}
          >
            Simulasi Normal (27.5°C / 70%)
          </button>

          <button
            type="button"
            className={`${styles.simBtn} ${styles.simBtnHot}`}
            disabled={simLoading}
            onClick={() => triggerSimulation({ t: 33.5, h: 55 }, 'Panas Ekstrem 33.5°C')}
          >
            Simulasi Panas Ekstrem (33.5°C / 55%)
          </button>

          <button
            type="button"
            className={styles.simBtn}
            disabled={simLoading}
            onClick={() => triggerSimulation({ sensorOk: false }, 'Sensor Error')}
          >
            Simulasi Sensor Error
          </button>
        </div>

        {simMsg && (
          <div className={`${styles.simFeedback} ${simMsg.isError ? styles.simFeedbackErr : ''}`}>
            {simMsg.text}
          </div>
        )}
      </div>
    </div>
  );
};
