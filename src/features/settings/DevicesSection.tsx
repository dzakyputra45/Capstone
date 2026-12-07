import React, { useEffect, useState } from 'react';
import { api, type DeviceInfo } from '../../lib/api';

export const DevicesSection: React.FC = () => {
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getDeviceInfo()
      .then((info) => {
        if (!cancelled) setDevice(info);
      })
      .catch((err: any) => {
        if (!cancelled) setNotice({ text: err.message || 'Gagal memuat info perangkat', isError: true });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRotateKey = async () => {
    setNotice(null);
    try {
      const nextKey = await api.rotateDeviceKey();
      setDevice((prev) => (prev ? { ...prev, deviceKey: nextKey } : prev));
      setNotice({
        text: 'Kunci perangkat berhasil diputar dan disimpan di server. Perbarui header x-device-key pada ESP32 jika mode wajib kunci aktif.',
        isError: false,
      });
    } catch (err: any) {
      setNotice({ text: err.message || 'Gagal memutar kunci perangkat', isError: true });
    }
    setTimeout(() => setNotice(null), 5000);
  };

  const handleToggleRequireKey = async (checked: boolean) => {
    setNotice(null);
    try {
      const updated = await api.setRequireDeviceKey(checked);
      setDevice((prev) => (prev ? { ...prev, requireDeviceKey: updated } : prev));
      setNotice({
        text: updated
          ? 'Validasi header x-device-key diaktifkan pada endpoint telemetri ESP32.'
          : 'Validasi x-device-key bersifat opsional (direkomendasikan saat testing hardware).',
        isError: false,
      });
    } catch (err: any) {
      setNotice({ text: err.message || 'Gagal mengubah pengaturan keamanan', isError: true });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <h3 style={{ fontSize: 16, color: 'var(--ink)' }}>Manajemen Perangkat IoT (Owner)</h3>
        <p style={{ fontSize: 13, color: 'var(--mute)' }}>
          Konfigurasi mikrokontroler ESP32, endpoint REST/WebSocket, dan kunci keamanan perangkat.
        </p>
      </div>

      {notice && (
        <div
          style={{
            padding: 12,
            borderRadius: 12,
            background: notice.isError ? 'rgba(161, 38, 38, 0.08)' : 'rgba(31, 107, 69, 0.08)',
            border: `1px solid ${notice.isError ? 'var(--bad)' : 'var(--ok)'}`,
            color: notice.isError ? 'var(--bad)' : 'var(--ok)',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {notice.text}
        </div>
      )}

      {loading || !device ? (
        <div style={{ color: 'var(--mute)', fontSize: 13 }}>
          {loading ? 'Memuat informasi perangkat...' : 'Data perangkat tidak tersedia.'}
        </div>
      ) : (
        <div style={{ background: 'var(--soft)', padding: 18, borderRadius: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink)' }}>{device.name}</div>
              <div style={{ fontSize: 12, color: 'var(--mute)' }}>ID Perangkat: {device.id}</div>
            </div>
            <span
              style={{
                padding: '4px 12px',
                borderRadius: 999,
                background: device.espOnline ? 'rgba(31, 107, 69, 0.15)' : 'rgba(161, 38, 38, 0.12)',
                color: device.espOnline ? 'var(--ok)' : 'var(--bad)',
                fontSize: 12,
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              {device.espOnline ? 'Online' : 'Menunggu Koneksi'}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>Protokol Komunikasi</div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{device.protocol}</div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>Endpoint Telemetri</div>
              <div style={{ fontSize: 13, fontWeight: 600, fontFamily: 'monospace' }}>POST {device.telemetryEndpoint}</div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>Endpoint Heartbeat</div>
              <div style={{ fontSize: 13, fontWeight: 600, fontFamily: 'monospace' }}>POST {device.heartbeatEndpoint}</div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>Kunci Perangkat (x-device-key)</div>
              <div style={{ fontSize: 12, fontWeight: 600, fontFamily: 'monospace', color: 'var(--gt)' }}>{device.deviceKey}</div>
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, color: 'var(--ink)', cursor: 'pointer', paddingTop: 4 }}>
            <input
              type="checkbox"
              checked={device.requireDeviceKey}
              onChange={(e) => handleToggleRequireKey(e.target.checked)}
            />
            <span>Wajibkan header <code>x-device-key</code> pada setiap request ESP32 (matikan saat testing awal)</span>
          </label>

          <div style={{ paddingTop: 4 }}>
            <button
              onClick={handleRotateKey}
              style={{
                padding: '8px 18px',
                borderRadius: 'var(--radius-pill)',
                background: 'var(--card)',
                border: '1px solid var(--line)',
                fontSize: 12.5,
                fontWeight: 600,
                color: 'var(--ink)',
              }}
            >
              Putar Kunci Keamanan (Rotate Key)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
