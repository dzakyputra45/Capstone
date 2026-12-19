import React, { useEffect, useState } from 'react';
import { useDashboardStore } from '../dashboard/state/reducer';
import { useSession } from '../auth/useSession';
import { authFetch } from '../../lib/api';
import { PasswordInput } from '../auth/PasswordInput';
import styles from './NotificationSection.module.css';
import { ROLE } from '../../lib/schemas';

interface TelegramRecipient {
  chatId: string;
  label: string;
}

export const NotificationSection: React.FC = () => {
  const { user } = useSession();
  const isOwner = user?.role === ROLE.OWNER;

  const notifPreferences = useDashboardStore((s) => s.notifPreferences);
  const updatePreference = useDashboardStore((s) => s.updateNotifPreference);

  const [botToken, setBotToken] = useState('');
  const [hasToken, setHasToken] = useState(false);
  const [maskedToken, setMaskedToken] = useState('');
  const [botUsername, setBotUsername] = useState('');
  const [recipients, setRecipients] = useState<TelegramRecipient[]>([]);
  const [newChatId, setNewChatId] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError: boolean } | null>(null);

  useEffect(() => {
    if (!isOwner) return;
    authFetch('/telegram')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        setHasToken(Boolean(data.hasToken));
        setMaskedToken(data.maskedToken || '');
        setBotUsername(data.botUsername || '');
        if (Array.isArray(data.recipients)) {
          setRecipients(data.recipients);
        } else if (data.chatId) {
          setRecipients([{ chatId: data.chatId, label: '' }]);
        }
        setEnabled(Boolean(data.enabled));
        updatePreference('telegram', Boolean(data.enabled));
      })
      .catch(() => {
        /* Server belum aktif */
      });
  }, [isOwner, updatePreference]);

  const syncPrefsToServer = async (nextPrefs: typeof notifPreferences) => {
    if (!isOwner) return;
    try {
      await authFetch('/telegram', {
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

  const saveTelegramConfig = async (nextRecipients: TelegramRecipient[], nextEnabled = enabled) => {
    const res = await authFetch('/telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        botToken: botToken.trim() || undefined,
        recipients: nextRecipients,
        enabled: nextEnabled,
        preferences: notifPreferences,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal menyimpan pengaturan');

    setHasToken(Boolean(data.hasToken));
    setMaskedToken(data.maskedToken || '');
    setBotUsername(data.botUsername || '');
    if (Array.isArray(data.recipients)) {
      setRecipients(data.recipients);
    }
    updatePreference('telegram', Boolean(data.enabled));
    setBotToken('');
    return data;
  };

  const handleAddRecipient = async () => {
    setStatusMsg(null);
    const cleanId = newChatId.trim();
    if (!cleanId) return;
    if (recipients.some((r) => r.chatId === cleanId)) {
      setStatusMsg({ text: `Chat ID ${cleanId} sudah terdaftar.`, isError: true });
      return;
    }

    const updated = [...recipients, { chatId: cleanId, label: newLabel.trim() }];
    setSaving(true);
    try {
      await saveTelegramConfig(updated);
      setNewChatId('');
      setNewLabel('');
      setStatusMsg({ text: `Akun ${cleanId} ditambahkan (${updated.length} terhubung).`, isError: false });
    } catch (err: any) {
      setStatusMsg({ text: err.message || 'Gagal menambah akun Telegram.', isError: true });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveRecipient = async (chatIdToRemove: string) => {
    setStatusMsg(null);
    const updated = recipients.filter((r) => r.chatId !== chatIdToRemove);
    setSaving(true);
    try {
      await saveTelegramConfig(updated);
      setStatusMsg({ text: `Akun ${chatIdToRemove} dihapus.`, isError: false });
    } catch (err: any) {
      setStatusMsg({ text: err.message || 'Gagal menghapus akun Telegram.', isError: true });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    if (!hasToken && !botToken.trim()) {
      setStatusMsg({ text: 'Masukkan Bot Token dari @BotFather terlebih dahulu.', isError: true });
      return;
    }

    const nextRecipients = [...recipients];
    const pendingId = newChatId.trim();
    if (pendingId && !nextRecipients.some((r) => r.chatId === pendingId)) {
      nextRecipients.push({ chatId: pendingId, label: newLabel.trim() });
    }

    setSaving(true);
    try {
      const data = await saveTelegramConfig(nextRecipients);
      setNewChatId('');
      setNewLabel('');
      const botTag = data.botUsername ? ` (@${data.botUsername})` : '';
      setStatusMsg({
        text: `Pengaturan Bot Telegram${botTag} tersimpan (${nextRecipients.length} akun terhubung).`,
        isError: false,
      });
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
      const res = await authFetch('/telegram/test', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Gagal mengirim pesan tes');
      }
      setStatusMsg({
        text: data.message || 'Pesan tes berhasil terkirim ke semua akun Telegram!',
        isError: Boolean(data.failed && data.failed.length > 0),
      });
    } catch (err: any) {
      setStatusMsg({
        text: `Gagal tes kirim: ${err.message}`,
        isError: true,
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.sectionHeader}>
        <h3>Preferensi Notifikasi Pribadi</h3>
        <p>
          {isOwner
            ? 'Pilih peringatan yang ingin Anda terima di aplikasi dan Telegram.'
            : 'Pilih peringatan yang ingin Anda terima di aplikasi.'}
        </p>
      </div>

      <div className={styles.prefList}>
        {[
          { key: 'fanOn', title: 'Blower Menyala', sub: 'Pemberitahuan saat blower berganti status ke ON' },
          { key: 'sensorOff', title: 'Sensor Mati', sub: 'Pemberitahuan saat telemetri sensor terputus' },
          { key: 'tempHigh', title: 'Suhu Melewati Ambang', sub: 'Peringatan suhu greenhouse di atas batas' },
          { key: 'espOffline', title: 'Alat Utama Terputus', sub: 'Peringatan ESP32 offline atau kehilangan sinyal' },
        ].map((item) => (
          <div key={item.key} className={styles.prefRow}>
            <div>
              <div className={styles.prefTitle}>{item.title}</div>
              <div className={styles.prefSub}>{item.sub}</div>
            </div>
            <input
              type="checkbox"
              className={styles.checkbox}
              checked={(notifPreferences as any)[item.key]}
              onChange={(e) => handleTogglePref(item.key as keyof typeof notifPreferences, e.target.checked)}
            />
          </div>
        ))}
      </div>

      {/* Integrasi Telegram (Khusus Owner) */}
      {isOwner && (
      <form onSubmit={handleSaveTelegram} className={styles.telegramForm}>
        <div className={styles.sectionHeader}>
          <h3>
            Bot Telegram
            {botUsername && <span className={styles.botBadge}>@{botUsername}</span>}
          </h3>
          <p>
            Masukkan <strong>Bot Token</strong> dari <code>@BotFather</code> dan tambahkan <strong>Chat ID</strong> tujuan (cek lewat <code>@userinfobot</code>). Setiap akun wajib chat <code>/start</code> ke bot terlebih dahulu.
          </p>
        </div>

        <label className={styles.toggleCard}>
          <div>
            <div className={styles.prefTitle}>Aktifkan Notifikasi Telegram</div>
            <div className={styles.prefSub}>
              Kirim peringatan otomatis ke semua akun Telegram yang terhubung
            </div>
          </div>
          <input
            type="checkbox"
            className={styles.checkbox}
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
        </label>

        <div className={styles.fieldGroup}>
          <label htmlFor="bot-token" className={styles.fieldLabel}>
            <span>Bot Token</span>
            {hasToken && <span className={styles.tokenSaved}>• Tersimpan ({maskedToken})</span>}
          </label>
          <PasswordInput
            id="bot-token"
            value={botToken}
            onChange={setBotToken}
            autoComplete="off"
            minLength={0}
            maxLength={100}
            required={false}
            placeholder={hasToken ? 'Kosongkan jika tidak ingin mengganti bot/token' : 'Contoh: 123456789:AAHxxx...'}
          />
        </div>

        {/* Daftar Akun Terhubung (kosong jika belum ada) */}
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>
            <span>Akun Telegram Penerima</span>
            {recipients.length > 0 && (
              <span className={styles.tokenSaved}>• {recipients.length} terhubung</span>
            )}
          </label>

          {recipients.length > 0 && (
            <div className={styles.recipientList}>
              {recipients.map((r) => (
                <div key={r.chatId} className={styles.recipientItem}>
                  <div className={styles.recipientInfo}>
                    <span className={styles.onlineDot} />
                    <span className={styles.recipientName}>
                      {r.label || 'Akun Telegram'}{' '}
                      <span className={styles.recipientId}>({r.chatId})</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.removeBtn}
                    onClick={() => handleRemoveRecipient(r.chatId)}
                    disabled={saving}
                  >
                    Hapus
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className={styles.addRow}>
            <input
              type="text"
              className={styles.input}
              value={newChatId}
              onChange={(e) => setNewChatId(e.target.value)}
              placeholder="Chat ID (contoh: 1483091535)"
            />
            <input
              type="text"
              className={styles.input}
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Label (opsional, misal: Budi)"
            />
            <button
              type="button"
              className={styles.addBtn}
              onClick={handleAddRecipient}
              disabled={saving || !newChatId.trim()}
            >
              + Tambah
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className={`${styles.statusBox} ${statusMsg.isError ? styles.statusErr : styles.statusOk}`}>
            {statusMsg.text}
          </div>
        )}

        <div className={styles.actionsRow}>
          <button type="submit" className={styles.primaryBtn} disabled={saving}>
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>

          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={testing || (!hasToken && !botToken) || recipients.length === 0}
            onClick={handleTestTelegram}
          >
            {testing ? 'Mengirim...' : 'Tes Kirim Pesan'}
          </button>
        </div>
      </form>
      )}
    </div>
  );
};
