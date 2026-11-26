import React, { useState } from 'react';
import { useDashboardStore } from '../dashboard/state/reducer';

export const NotificationSection: React.FC = () => {
  const notifPreferences = useDashboardStore((s) => s.notifPreferences);
  const updatePreference = useDashboardStore((s) => s.updateNotifPreference);

  const [telegramCode, setTelegramCode] = useState('');
  const [telegramStatus, setTelegramStatus] = useState<string | null>(null);

  const handleGenerateTelegramCode = () => {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setTelegramCode(code);
    setTelegramStatus(`Kode tautan Anda: ${code} (Berlaku 10 menit). Kirim kode ini ke bot @AnggrekAstutiBot di Telegram.`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <h3 style={{ fontSize: 16, marginBottom: 8, color: 'var(--ink)' }}>Preferensi Notifikasi Pribadi</h3>
        <p style={{ fontSize: 13, color: 'var(--mute)' }}>
          Pilih peringatan yang ingin Anda terima di aplikasi dan Telegram.
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {[
          { key: 'fanOn', title: 'Blower Menyala', sub: 'Pemberitahuan saat blower berganti status ke ON' },
          { key: 'sensorOff', title: 'Sensor Mati', sub: 'Pemberitahuan saat telemetri sensor terputus' },
          { key: 'tempHigh', title: 'Suhu Melewati Ambang', sub: 'Peringatan suhu greenhouse di atas batas' },
          { key: 'espOffline', title: 'Alat Utama Terputus', sub: 'Peringatan ESP32 offline atau kehilangan sinyal' },
        ].map((item) => (
          <div
            key={item.key}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              background: 'var(--soft)',
              borderRadius: 14,
            }}
          >
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>{item.title}</div>
              <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>{item.sub}</div>
            </div>
            <input
              type="checkbox"
              checked={(notifPreferences as any)[item.key]}
              onChange={(e) => updatePreference(item.key as any, e.target.checked)}
              style={{ width: 18, height: 18, accentColor: 'var(--gt)', cursor: 'pointer' }}
            />
          </div>
        ))}
      </div>

      {/* Integrasi Telegram */}
      <div style={{ borderTop: '1px solid var(--line)', paddingTop: 18 }}>
        <h3 style={{ fontSize: 16, marginBottom: 8, color: 'var(--ink)' }}>Sambungkan ke Telegram</h3>
        <p style={{ fontSize: 13, color: 'var(--mute)', marginBottom: 14 }}>
          Dapatkan notifikasi darurat langsung ke akun Telegram pribadi Anda secara realtime.
        </p>

        {telegramStatus && (
          <div
            style={{
              padding: 14,
              borderRadius: 12,
              background: 'rgba(185, 140, 60, 0.1)',
              border: '1px solid var(--gt)',
              color: 'var(--ink)',
              fontSize: 13,
              marginBottom: 14,
              lineHeight: 1.4,
            }}
          >
            {telegramStatus}
          </div>
        )}

        <button
          onClick={handleGenerateTelegramCode}
          style={{
            padding: '10px 20px',
            borderRadius: 'var(--radius-pill)',
            background: 'var(--card)',
            border: '1px solid var(--line)',
            color: 'var(--gt)',
            fontWeight: 700,
            fontSize: 13,
          }}
        >
          {telegramCode ? 'Buat Kode Baru' : 'Dapatkan Kode Tautan Telegram'}
        </button>
      </div>
    </div>
  );
};
