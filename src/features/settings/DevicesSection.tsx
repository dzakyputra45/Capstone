import React, { useState } from 'react';
import { api } from '../../lib/api';
import { useSession } from '../auth/useSession';

export const DevicesSection: React.FC = () => {
  const { user } = useSession();
  const [deviceKey, setDeviceKey] = useState('sec_esp32_7f99b2401c');
  const [notice, setNotice] = useState<string | null>(null);

  const handleRotateKey = () => {
    const newKey = 'sec_esp32_' + Math.random().toString(36).substring(2, 10);
    setDeviceKey(newKey);
    setNotice('Kunci perangkat berhasil diputar. Harap perbarui flash config ESP32.');
    if (user) {
      api.addAudit(user.email, 'ROTATE_DEVICE_KEY', 'Kunci rahasia ESP32 diputar (HMAC renewed)');
    }
    setTimeout(() => setNotice(null), 4000);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <h3 style={{ fontSize: 16, color: 'var(--ink)' }}>Manajemen Perangkat IoT (Owner)</h3>
        <p style={{ fontSize: 13, color: 'var(--mute)' }}>
          Konfigurasi mikrokontroler ESP32, topik MQTT, dan kredensial keamanan.
        </p>
      </div>

      {notice && (
        <div
          style={{
            padding: 12,
            borderRadius: 12,
            background: 'rgba(31, 107, 69, 0.08)',
            border: '1px solid var(--ok)',
            color: 'var(--ok)',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {notice}
        </div>
      )}

      {/* Detail Perangkat */}
      <div style={{ background: 'var(--soft)', padding: 18, borderRadius: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink)' }}>ESP32 Node A (Kontrol Blower & Sensor)</div>
            <div style={{ fontSize: 12, color: 'var(--mute)' }}>ID Perangkat: gh-node-esp32-01</div>
          </div>
          <span style={{ padding: '4px 12px', borderRadius: 999, background: 'rgba(31, 107, 69, 0.15)', color: 'var(--ok)', fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
            Terpasang
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>Versi Firmware</div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>v2.4.1 (OTA Signed)</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>Topik Telemetri</div>
            <div style={{ fontSize: 13, fontWeight: 600, fontFamily: 'monospace' }}>gh/a/telemetry</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>Topik Perintah</div>
            <div style={{ fontSize: 13, fontWeight: 600, fontFamily: 'monospace' }}>gh/a/cmd</div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>Kunci HMAC Perangkat</div>
            <div style={{ fontSize: 12, fontWeight: 600, fontFamily: 'monospace', color: 'var(--gt)' }}>{deviceKey}</div>
          </div>
        </div>

        <div style={{ paddingTop: 8 }}>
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
    </div>
  );
};
