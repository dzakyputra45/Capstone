import { useEffect, useRef } from 'react';
import { useDashboardStore } from '../features/dashboard/state/reducer';
import { getAuthToken } from '../lib/api';

export function useTelemetry() {
  const tickSeconds = useDashboardStore((s) => s.tickSeconds);
  const applyServerState = useDashboardStore((s) => s.applyServerState);

  // 1. Timer 1 detik untuk menghitung status waktu & timer internal
  useEffect(() => {
    const secTimer = setInterval(() => {
      tickSeconds();
    }, 1000);
    return () => clearInterval(secTimer);
  }, [tickSeconds]);

  // 2. Koneksi ke Backend: WebSocket Real-Time dengan Pengecekan Anggun
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    let isMounted = true;
    let isChecking = false;

    // Fungsi menghubungkan WebSocket
    const connectWs = () => {
      if (!isMounted || wsRef.current) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const token = getAuthToken();
      const wsUrl = `${protocol}//${window.location.host}/ws${token ? `?token=${encodeURIComponent(token)}` : ''}`;

      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'state' && msg.data) {
              applyServerState(msg.data);
            }
          } catch {}
        };

        ws.onclose = () => {
          wsRef.current = null;
          // Jadwalkan pengecekan ulang setelah 6 detik jika server terputus
          if (isMounted && !reconnectTimeoutRef.current) {
            reconnectTimeoutRef.current = window.setTimeout(checkAndConnect, 6000);
          }
        };

        ws.onerror = () => {
          try {
            ws.close();
          } catch {}
        };
      } catch {
        wsRef.current = null;
        if (isMounted && !reconnectTimeoutRef.current) {
          reconnectTimeoutRef.current = window.setTimeout(checkAndConnect, 6000);
        }
      }
    };

    // Cek dulu apakah backend aktif sebelum membuka WebSocket
    const checkAndConnect = async () => {
      if (!isMounted || isChecking) return;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }

      isChecking = true;
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (isMounted) {
            applyServerState(data);
            // Server aktif, sambungkan WebSocket jika belum ada
            if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
              connectWs();
            }
          }
        }
      } catch {
        // Backend server belum dinyalakan, coba lagi secara berkala tanpa spam
      } finally {
        isChecking = false;
      }
    };

    // Jalankan pemeriksaan awal
    checkAndConnect();

    // Polling santai setiap 10 detik sebagai heartbeat/penjaga koneksi
    const backupInterval = setInterval(() => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        checkAndConnect();
      }
    }, 10000);

    return () => {
      isMounted = false;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      clearInterval(backupInterval);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [applyServerState]);
}
