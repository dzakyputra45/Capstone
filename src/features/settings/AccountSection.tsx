import React, { useState } from 'react';
import { useSession } from '../auth/useSession';
import { api, MIN_PASSWORD_LEN, MAX_PASSWORD_LEN } from '../../lib/api';

export const AccountSection: React.FC = () => {
  const { user, logout } = useSession();
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [msg, setMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [sessionMsg, setSessionMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [savingPass, setSavingPass] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < MIN_PASSWORD_LEN || newPass.length > MAX_PASSWORD_LEN) {
      setMsg({ text: `Sandi baru harus ${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter`, isError: true });
      return;
    }
    if (newPass !== confirmPass) {
      setMsg({ text: 'Konfirmasi sandi tidak sesuai', isError: true });
      return;
    }

    if (!user) return;
    setSavingPass(true);
    setMsg(null);
    try {
      await api.changePassword(currentPass, newPass);
      setMsg({ text: 'Sandi berhasil diubah.', isError: false });
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
    } catch (err: any) {
      setMsg({ text: err.message || 'Gagal mengubah sandi', isError: true });
    } finally {
      setSavingPass(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setSessionMsg(null);
    try {
      const res = await api.revokeOtherSessions();
      setSessionMsg({
        text: `Berhasil mencabut ${res.revokedCount} sesi aktif di perangkat lain.`,
        isError: false,
      });
    } catch (err: any) {
      setSessionMsg({
        text: err.message || 'Gagal mencabut sesi perangkat lain.',
        isError: true,
      });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Profil Singkat */}
      <div style={{ background: 'var(--soft)', padding: 18, borderRadius: 16 }}>
        <h3 style={{ fontSize: 16, marginBottom: 8, color: 'var(--ink)' }}>Profil Pengguna</h3>
        <p style={{ fontSize: 13, color: 'var(--mute)', marginBottom: 4 }}>
          Nama: <strong style={{ color: 'var(--ink)' }}>{user?.name}</strong>
        </p>
        <p style={{ fontSize: 13, color: 'var(--mute)', marginBottom: 4 }}>
          Email: <strong style={{ color: 'var(--ink)' }}>{user?.email}</strong>
        </p>
        <p style={{ fontSize: 13, color: 'var(--mute)' }}>
          Peran: <strong style={{ color: 'var(--gt)', textTransform: 'uppercase' }}>{user?.role}</strong>
        </p>
      </div>

      {/* Ganti Sandi */}
      <form onSubmit={handlePasswordChange} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h3 style={{ fontSize: 16, color: 'var(--ink)' }}>Ubah Sandi</h3>

        {msg && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
              color: msg.isError ? 'var(--bad)' : 'var(--ok)',
              background: msg.isError ? 'rgba(161, 38, 38, 0.08)' : 'rgba(31, 107, 69, 0.08)',
            }}
          >
            {msg.text}
          </div>
        )}

        <div>
          <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
            Sandi Sekarang
          </label>
          <input
            type="password"
            value={currentPass}
            onChange={(e) => setCurrentPass(e.target.value)}
            minLength={MIN_PASSWORD_LEN}
            maxLength={MAX_PASSWORD_LEN}
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid var(--line)',
              background: 'var(--card)',
              color: 'var(--ink)',
            }}
            required
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
            Sandi Baru ({MIN_PASSWORD_LEN}–{MAX_PASSWORD_LEN} Karakter)
          </label>
          <input
            type="password"
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            minLength={MIN_PASSWORD_LEN}
            maxLength={MAX_PASSWORD_LEN}
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid var(--line)',
              background: 'var(--card)',
              color: 'var(--ink)',
            }}
            required
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
            Konfirmasi Sandi Baru
          </label>
          <input
            type="password"
            value={confirmPass}
            onChange={(e) => setConfirmPass(e.target.value)}
            minLength={MIN_PASSWORD_LEN}
            maxLength={MAX_PASSWORD_LEN}
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid var(--line)',
              background: 'var(--card)',
              color: 'var(--ink)',
            }}
            required
          />
        </div>

        <button
          type="submit"
          disabled={savingPass}
          style={{
            alignSelf: 'flex-start',
            padding: '10px 22px',
            borderRadius: 'var(--radius-pill)',
            background: 'var(--gold)',
            color: '#17130f',
            fontWeight: 700,
            fontSize: 13.5,
          }}
        >
          {savingPass ? 'Menyimpan...' : 'Simpan Sandi Baru'}
        </button>
      </form>

      {/* Passkey & Sesi */}
      <div style={{ borderTop: '1px solid var(--line)', paddingTop: 18 }}>
        <h3 style={{ fontSize: 16, marginBottom: 12, color: 'var(--ink)' }}>Keamanan & Sesi</h3>
        {sessionMsg && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
              marginBottom: 12,
              color: sessionMsg.isError ? 'var(--bad)' : 'var(--ok)',
              background: sessionMsg.isError ? 'rgba(161, 38, 38, 0.08)' : 'rgba(31, 107, 69, 0.08)',
            }}
          >
            {sessionMsg.text}
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              padding: '12px 16px',
              background: 'var(--soft)',
              borderRadius: 12,
              opacity: 0.7,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>Kunci Sandi (Passkey)</div>
              <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>WebAuthn biometrik belum diaktifkan pada server lokal</div>
            </div>
            <button
              type="button"
              disabled
              style={{
                padding: '6px 14px',
                borderRadius: 'var(--radius-pill)',
                border: '1px solid var(--line)',
                background: 'var(--card)',
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--mute)',
                cursor: 'not-allowed',
              }}
            >
              Belum Tersedia
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              padding: '12px 16px',
              background: 'var(--soft)',
              borderRadius: 12,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>Sesi Perangkat Lain</div>
              <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>Cabut akses masuk dari browser atau ponsel lain</div>
            </div>
            <button
              onClick={handleRevokeOtherSessions}
              style={{
                padding: '6px 14px',
                borderRadius: 'var(--radius-pill)',
                border: '1px solid var(--bad)',
                background: 'transparent',
                color: 'var(--bad)',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              Keluar dari Perangkat Lain
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              padding: '12px 16px',
              background: 'rgba(153, 27, 27, 0.06)',
              border: '1px solid rgba(153, 27, 27, 0.2)',
              borderRadius: 12,
            }}
          >
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--bad)' }}>Keluar dari Akun</div>
              <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>Akhiri sesi saat ini dan kembali ke halaman login</div>
            </div>
            <button
              onClick={() => {
                logout();
                window.location.href = '/';
              }}
              style={{
                padding: '7px 16px',
                borderRadius: 'var(--radius-pill)',
                border: 'none',
                background: 'var(--bad)',
                color: '#ffffff',
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              Keluar Akun
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
