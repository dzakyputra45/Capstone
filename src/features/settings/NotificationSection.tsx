import React, { useEffect, useState } from 'react';
import { useDashboardStore } from '../dashboard/state/reducer';

export const NotificationSection: React.FC = () => {
  const notifPreferences = useDashboardStore((s) => s.notifPreferences);
  const updatePreference = useDashboardStore((s) => s.updateNotifPreference);

  const [botToken, setBotToken] = useState('');
  const [hasToken, setHasToken] = useState(false);
  const [maskedToken, setMaskedToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError: boolean } | null>(null);

  // Muat konfigurasi Telegram dari server saat halaman dibuka
  useEffect(() => {
    fetch('/api/telegram')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        setHasToken(Boolean(data.hasToken));
        setMaskedToken(data.maskedToken || '');
        setChatId(data.chatId || '');
        setEnabled(Boolean(data.enabled));
      })
      .catch(() => {
        /* Server belum aktif */
      });
  }, []);

  const syncPrefsToServer = async (nextPrefs: typeof notifPreferences) => {
    try {
      await fetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferences: nextPrefs }),
      });
    } catch {
      /* Abaikan jika server offline */
    }
  };

  const handleTogglePref = (key: keyof typeof notifPreferences, checked: boolean) => {
    updatePreference(key, checked);
    syncPrefsToServer({ ...notifPreferences, [key]: checked });
  };

  const handleSaveTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    if (!hasToken && !botToken.trim()) {
      setStatusMsg({ text: 'Masukkan Bot Token dari @BotFather terlebih dahulu.', isError: true });
      return;
    }
    if (!chatId.trim()) {
      setStatusMsg({ text: 'Masukkan Chat ID Telegram tujuan.', isError: true });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          botToken: botToken.trim() || undefined,
          chatId: chatId.trim(),
          enabled,
          preferences: notifPreferences,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan pengaturan');

      setHasToken(Boolean(data.hasToken));
      setMaskedToken(data.maskedToken || '');
      setBotToken('');
      setStatusMsg({ text: 'Pengaturan Bot Telegram berhasil disimpan!', isError: false });
    } catch (err: any) {
      setStatusMsg({ text: err.message || 'Gagal terhubung ke server backend.', isError: true });
    } finally {
      setSaving(false);
    }
  };

  const handleTestTelegram = async () => {
    setStatusMsg(null);
    setTesting(true);
    try {
      const res = await fetch('/api/telegram/test', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Gagal mengirim pesan tes');
      }
      setStatusMsg({ text: 'Pesan tes berhasil terkirim ke Telegram! Cek chat bot Anda.', isError: false });
    } catch (err: any) {
      setStatusMsg({
        text: `Gagal tes kirim: ${err.message}. Pastikan Bot Token, Chat ID, dan server aktif.`,
        isError: true,
      });
    } finally {
      setTesting(false);
    }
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
              onChange={(e) => handleTogglePref(item.key as keyof typeof notifPreferences, e.target.checked)}
              style={{ width: 18, height: 18, accentColor: 'var(--gt)', cursor: 'pointer' }}
            />
          </div>
        ))}
      </div>

      {/* Integrasi Telegram (Bot Token + Chat ID) */}
      <form
        onSubmit={handleSaveTelegram}
        style={{ borderTop: '1px solid var(--line)', paddingTop: 18, display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <div>
          <h3 style={{ fontSize: 16, marginBottom: 6, color: 'var(--ink)' }}>Sambungkan ke Bot Telegram</h3>
          <p style={{ fontSize: 13, color: 'var(--mute)', lineHeight: 1.5 }}>
            Masukkan <strong>Bot Token</strong> dari <code>@BotFather</code> dan <strong>Chat ID</strong> Anda (cek lewat <code>@userinfobot</code>). Jangan lupa chat <code>/start</code> ke bot Anda terlebih dahulu.
          </p>
        </div>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            background: 'var(--soft)',
            borderRadius: 14,
            cursor: 'pointer',
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>Aktifkan Notifikasi Telegram</div>
            <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>
              Kirim peringatan greenhouse otomatis ke Telegram saat server menyala
            </div>
          </div>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            style={{ width: 18, height: 18, accentColor: 'var(--gt)', cursor: 'pointer' }}
          />
        </label>

        <div>
          <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 6, color: 'var(--ink)' }}>
            Bot Token (API Key dari @BotFather){' '}
            {hasToken && <span style={{ color: 'var(--ok)', fontWeight: 600 }}>• Tersimpan ({maskedToken})</span>}
          </label>
          <input
            type="password"
            value={botToken}
            onChange={(e) => setBotToken(e.target.value)}
            placeholder={hasToken ? 'Kosongkan jika tidak ingin mengganti token' : 'Contoh: 123456789:AAHxxx...'}
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid var(--line)',
              background: 'var(--card)',
              color: 'var(--ink)',
              fontSize: 13,
            }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 6, color: 'var(--ink)' }}>
            Chat ID Tujuan (cek di @userinfobot)
          </label>
          <input
            type="text"
            value={chatId}
            onChange={(e) => setChatId(e.target.value)}
            placeholder="Contoh: 123456789"
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid var(--line)',
              background: 'var(--card)',
              color: 'var(--ink)',
              fontSize: 13,
            }}
          />
        </div>

        {statusMsg && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
              color: statusMsg.isError ? 'var(--bad)' : 'var(--ok)',
              background: statusMsg.isError ? 'rgba(161, 38, 38, 0.08)' : 'rgba(31, 107, 69, 0.08)',
              border: `1px solid ${statusMsg.isError ? 'rgba(161, 38, 38, 0.25)' : 'rgba(31, 107, 69, 0.25)'}`,
            }}
          >
            {statusMsg.text}
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="submit"
            disabled={saving}
            style={{
              padding: '10px 20px',
              borderRadius: 'var(--radius-pill)',
              background: 'var(--gold)',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: 13,
              opacity: saving ? 0.6 : 1,
            }}
          >
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>

          <button
            type="button"
            disabled={testing || (!hasToken && !botToken)}
            onClick={handleTestTelegram}
            style={{
              padding: '10px 20px',
              borderRadius: 'var(--radius-pill)',
              background: 'var(--card)',
              border: '1px solid var(--line)',
              color: 'var(--gt)',
              fontWeight: 700,
              fontSize: 13,
              opacity: testing || (!hasToken && !botToken) ? 0.5 : 1,
            }}
          >
            {testing ? 'Mengirim...' : 'Tes Kirim Pesan'}
          </button>
        </div>
      </form>
    </div>
  );
};
