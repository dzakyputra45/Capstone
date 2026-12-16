import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, MIN_PASSWORD_LEN, MAX_PASSWORD_LEN, type InviteInfo } from '../../lib/api';
import styles from './InvitePage.module.css';

export const InvitePage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [loadingInvite, setLoadingInvite] = useState<boolean>(Boolean(token));
  const [errorMsg, setErrorMsg] = useState<string | null>(token ? null : 'Tautan undangan tidak lengkap.');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    api
      .getInviteInfo(token)
      .then((info) => {
        if (!cancelled) {
          setInvite(info);
          setErrorMsg(null);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setErrorMsg(err.message || 'Tautan undangan tidak ditemukan atau sudah tidak berlaku.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingInvite(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite || !token) return;

    if (password.length < MIN_PASSWORD_LEN || password.length > MAX_PASSWORD_LEN) {
      setErrorMsg(`Sandi harus memiliki panjang ${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter.`);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi sandi tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      await api.acceptInvite(token, password);
      setSuccess(true);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal mengaktifkan akun.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.header}>
          <div className={styles.logoBadge}>
            <img src="/logo.png" alt="Logo Anggrek Astuti" className={styles.logoImg} />
          </div>
          <h1 className={styles.title}>Aktivasi Akun</h1>
          <p className={styles.subtitle}>Selamat datang di Greenhouse Anggrek Astuti</p>
        </div>

        {loadingInvite ? (
          <div className={styles.inviteInfo}>Memeriksa tautan undangan...</div>
        ) : errorMsg ? (
          <div className={styles.errorBox}>
            <p>{errorMsg}</p>
            <button className={styles.linkBtn} onClick={() => navigate('/')}>
              Kembali ke Login
            </button>
          </div>
        ) : success ? (
          <div className={styles.successBox}>
            <p className={styles.successTitle}>Akun Berhasil Dibuat!</p>
            <p className={styles.successSub}>
              Silakan login menggunakan username <strong>{invite?.username}</strong> dan sandi yang baru Anda buat.
            </p>
            <button className={styles.submitBtn} onClick={() => navigate('/')}>
              Ke Halaman Login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.inviteInfo}>
              <div>Nama: <strong>{invite?.name}</strong></div>
              <div>Username: <strong>{invite?.username}</strong></div>
              <div>Peran: <strong className={styles.roleTag}>{invite?.role.toUpperCase()}</strong></div>
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Buat Sandi Baru ({MIN_PASSWORD_LEN}–{MAX_PASSWORD_LEN} Karakter)</label>
              <input
                type="password"
                className={styles.input}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={`${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter`}
                minLength={MIN_PASSWORD_LEN}
                maxLength={MAX_PASSWORD_LEN}
                required
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Konfirmasi Sandi</label>
              <input
                type="password"
                className={styles.input}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi sandi baru"
                minLength={MIN_PASSWORD_LEN}
                maxLength={MAX_PASSWORD_LEN}
                required
              />
            </div>

            <button type="submit" className={styles.submitBtn} disabled={submitting}>
              {submitting ? 'Mengaktifkan...' : 'Aktifkan Akun & Selesai'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
