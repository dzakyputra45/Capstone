import { useEffect } from 'react';
import { useDashboardStore } from '../features/dashboard/state/reducer';
import { apiFetch } from '../lib/api';

// Status dibaca berkala (tidak ada koneksi yang tetap terbuka di Vercel).
// ESP32 mengirim data tiap ~10 detik, jadi 5 detik sudah cukup segar.
const STATE_POLL_MS = 5_000;
// Grafik 1 titik per menit
const CHART_POLL_MS = 60_000;

export function useTelemetry() {
  const tickSeconds = useDashboardStore((s) => s.tickSeconds);
  const applyServerState = useDashboardStore((s) => s.applyServerState);
  const setChartHistory = useDashboardStore((s) => s.setChartHistory);
  const setChartFailed = useDashboardStore((s) => s.setChartFailed);

  // 1. Timer 1 detik untuk menghitung status waktu & timer internal
  useEffect(() => {
    const secTimer = setInterval(() => {
      tickSeconds();
    }, 1000);
    return () => clearInterval(secTimer);
  }, [tickSeconds]);

  // 2. Ambil status dan grafik dari server selama halaman terlihat
  useEffect(() => {
    let cancelled = false;
    let stateTimer: number | undefined;
    let chartTimer: number | undefined;

    const loadState = async () => {
      try {
        const res = await apiFetch('/state', { cache: 'no-store' });
        if (res.ok && !cancelled) applyServerState(await res.json());
      } catch {
        // Server belum aktif atau jaringan putus; dicoba lagi pada giliran berikutnya
      }
    };

    const loadChart = async () => {
      try {
        const res = await apiFetch('/chart', { cache: 'no-store' });
        if (cancelled) return;
        if (!res.ok) return setChartFailed();
        const data = await res.json();
        if (Array.isArray(data.chartHistory)) setChartHistory(data.chartHistory);
      } catch {
        // dicoba lagi pada giliran berikutnya
        if (!cancelled) setChartFailed();
      }
    };

    const start = () => {
      if (stateTimer !== undefined) return;
      loadState();
      loadChart();
      stateTimer = window.setInterval(loadState, STATE_POLL_MS);
      chartTimer = window.setInterval(loadChart, CHART_POLL_MS);
    };

    const stop = () => {
      window.clearInterval(stateTimer);
      window.clearInterval(chartTimer);
      stateTimer = undefined;
      chartTimer = undefined;
    };

    // Tab yang tersembunyi tidak perlu membebani server
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVisibility);
    if (!document.hidden) start();

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      stop();
    };
  }, [applyServerState, setChartHistory, setChartFailed]);
}
