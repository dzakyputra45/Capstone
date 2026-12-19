import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, MIN_PASSWORD_LEN, MAX_PASSWORD_LEN } from '../../lib/api';
import { PasswordInput } from './PasswordInput';
import styles from './LoginPage.module.css';
import { assetUrl } from '../../lib/config';

export const ForgotPasswordPage: React.FC = () => {
  const location = useLocation();

  const [status, setStatus] = useState<'checking' | 'form' | 'askOwner' | 'done'>('checking');
  const [needsKey, setNeedsKey] = useState(false);
  const [resetKey, setResetKey] = useState('');
  const [username, setUsername] = useState<string>(location.state?.username ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getResetAccess()
      .then(({ allowed, needsKey: keyRequired }) => {
        if (cancelled) return;
        setNeedsKey(!allowed && keyRequired);
        setStatus(allowed || keyRequired ? 'form' : 'askOwner');
      })
      .catch((err: any) => {
        if (!cancelled) setErrorMsg(err.message || 'Gagal menghubungi server');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (password.length < MIN_PASSWORD_LEN || password.length > MAX_PASSWORD_LEN) {
      setErrorMsg(`Sandi baru harus ${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter.`);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi sandi tidak sama.');
      return;
    }
    setLoading(true);
    try {
      await api.resetPassword(username, password, needsKey ? resetKey : undefined);
      setStatus('done');
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal mengubah sandi');
    } finally {
      setLoading(false);
    }
  };

  const errorBox = errorMsg && (
    <div className={styles.errorInline} role="alert">
      {errorMsg}
    </div>
  );

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.header}>
          <div className={styles.logoBadge}>
            <img src={assetUrl('logo.png')} alt="Logo Anggrek Astuti" className={styles.logoImg} />
          </div>
          <h1 className={styles.title}>Ubah Sandi</h1>
        </div>

        {status === 'form' ? (
          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="username">
                Username
              </label>
              <input
                id="username"
                type="text"
                className={styles.input}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Contoh: budi"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
              />
            </div>

            {needsKey && (
              <div className={styles.field}>
                <label className={styles.label} htmlFor="reset-key">
                  Kunci reset
                </label>
                <PasswordInput
                  id="reset-key"
                  value={resetKey}
                  onChange={setResetKey}
                  autoComplete="off"
                  placeholder="Dari pengaturan Vercel"
                  minLength={0}
                  maxLength={128}
                />
                <p className={styles.info}>
                  Kunci ini ada di Vercel: Settings → Environment Variables → RESET_KEY. Pegawai: minta owner membuat sandi
                  sementara.
                </p>
              </div>
            )}

            <div className={styles.field}>
              <label className={styles.label} htmlFor="new-password">
                Sandi baru
              </label>
              <PasswordInput id="new-password" value={password} onChange={setPassword} autoComplete="new-password" />
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="confirm-password">
                Ulangi sandi baru
              </label>
              <PasswordInput
                id="confirm-password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                autoComplete="new-password"
                placeholder="Ketik sekali lagi"
              />
            </div>

            {errorBox}

            <button type="submit" className={styles.submitBtn} disabled={loading}>
              {loading ? 'Menyimpan...' : 'Simpan sandi baru'}
            </button>

            <Link to="/" className={styles.forgotBtn}>
              Kembali ke login
            </Link>
          </form>
        ) : (
          <div className={styles.form}>
            {status === 'checking' && !errorMsg && <p className={styles.info}>Memeriksa perangkat...</p>}
            {status === 'askOwner' && (
              <>
                <p className={styles.info}>
                  <strong>Pegawai:</strong> minta owner membuka menu Kelola Pengguna, lalu menekan <strong>Reset sandi</strong>{' '}
                  di akun Anda. Anda akan diberi sandi sementara untuk masuk.
                </p>
                <p className={styles.info}>
                  <strong>Owner:</strong> ganti sandi dari laptop server, atau isi RESET_KEY di pengaturan Vercel supaya
                  bisa diganti dari sini.
                </p>
              </>
            )}
            {status === 'done' && (
              <p className={styles.info} role="status">
                Sandi <strong>{username}</strong> berhasil diubah. Silakan masuk dengan sandi baru.
              </p>
            )}
            {errorBox}
            <Link to="/" className={styles.guestBtn}>
              Ke halaman login
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};
