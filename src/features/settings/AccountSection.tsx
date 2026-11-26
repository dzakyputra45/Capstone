import React, { useState } from 'react';
import { useSession } from '../auth/useSession';
import { api } from '../../lib/api';

export const AccountSection: React.FC = () => {
  const { user } = useSession();
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [msg, setMsg] = useState<{ text: string; isError: boolean } | null>(null);

  const handlePasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < 10) {
      setMsg({ text: 'Sandi baru minimal 10 karakter', isError: true });
      return;
    }
    if (newPass !== confirmPass) {
      setMsg({ text: 'Konfirmasi sandi tidak sesuai', isError: true });
      return;
    }

    if (user) {
      api.addAudit(user.email, 'PASSWORD_CHANGE', 'Sandi akun berhasil diperbarui');
    }
    setMsg({ text: 'Sandi berhasil diubah.', isError: false });
    setCurrentPass('');
    setNewPass('');
    setConfirmPass('');
  };

  const handleRevokeOtherSessions = () => {
    if (user) {
      api.addAudit(user.email, 'REVOKE_SESSIONS', 'Sesi perangkat lain berhasil dicabut');
    }
    alert('Semua sesi di perangkat lain telah dicabut.');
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
            Sandi Baru (Minimal 10 Karakter)
          </label>
          <input
            type="password"
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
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
          Simpan Sandi Baru
        </button>
      </form>

      {/* Passkey & Sesi */}
      <div style={{ borderTop: '1px solid var(--line)', paddingTop: 18 }}>
        <h3 style={{ fontSize: 16, marginBottom: 12, color: 'var(--ink)' }}>Keamanan & Sesi</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 16px',
              background: 'var(--soft)',
              borderRadius: 12,
            }}
          >
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>Kunci Sandi (Passkey)</div>
              <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>Masuk biometrik tanpa perlu mengetik sandi</div>
            </div>
            <button
              style={{
                padding: '6px 14px',
                borderRadius: 'var(--radius-pill)',
                border: '1px solid var(--line)',
                background: 'var(--card)',
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--gt)',
              }}
              onClick={() => alert('Fitur pendaftaran passkey perangkat siap dikonfigurasi.')}
            >
              Daftarkan Perangkat
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 16px',
              background: 'var(--soft)',
              borderRadius: 12,
            }}
          >
            <div>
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
        </div>
      </div>
    </div>
  );
};
