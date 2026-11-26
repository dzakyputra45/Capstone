import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from './useSession';
import { MIN_PASSWORD_LEN, MAX_PASSWORD_LEN } from '../../lib/api';
import styles from './LoginPage.module.css';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, isLoggedIn } = useSession();

  const [email, setEmail] = useState('owner@anggrekastuti.id');
  const [password, setPassword] = useState('AnggrekAstuti123!');
  const [keepLoggedIn, setKeepLoggedIn] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Jika sudah login, langsung ke /dashboard
  React.useEffect(() => {
    if (isLoggedIn) {
      navigate('/dashboard', { replace: true });
    }
  }, [isLoggedIn, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password.length < MIN_PASSWORD_LEN || password.length > MAX_PASSWORD_LEN) {
      setErrorMsg(`Sandi harus ${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter.`);
      return;
    }

    setLoading(true);

    try {
      await login(email, password, keepLoggedIn);
      navigate('/dashboard');
    } catch (err: any) {
      setErrorMsg(err.message || 'Email atau sandi salah');
    } finally {
      setLoading(false);
    }
  };

  const handlePasskey = () => {
    // Passkey stub
    setErrorMsg('Masuk dengan Passkey memerlukan pendaftaran di Pengaturan perangkat.');
  };

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.header}>
          <div className={styles.logoBadge}>
            <img src="/logo.png" alt="Logo Anggrek Astuti" className={styles.logoImg} />
          </div>
          <h1 className={styles.title}>Anggrek Astuti</h1>
          <p className={styles.subtitle}>Sistem Pemantauan & Kontrol Greenhouse</p>
        </div>

        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              className={styles.input}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@anggrekastuti.id"
              autoComplete="email"
              required
            />
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <label className={styles.label} htmlFor="password">
                Sandi
              </label>
              <button
                type="button"
                className={styles.forgotBtn}
                onClick={() => alert('Untuk mereset sandi, silakan hubungi owner greenhouse.')}
              >
                Lupa sandi?
              </button>
            </div>
            <input
              id="password"
              type="password"
              className={styles.input}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={`${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter`}
              minLength={MIN_PASSWORD_LEN}
              maxLength={MAX_PASSWORD_LEN}
              autoComplete="current-password"
              required
            />
          </div>

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={keepLoggedIn}
              onChange={(e) => setKeepLoggedIn(e.target.checked)}
              className={styles.checkbox}
            />
            <span className={styles.checkboxLabel}>Tetap masuk 30 hari</span>
          </label>

          {errorMsg && <div className={styles.errorInline}>{errorMsg}</div>}

          <button type="submit" className={styles.submitBtn} disabled={loading}>
            {loading ? 'Memverifikasi...' : 'Masuk'}
          </button>

          <div className={styles.divider}>
            <span>atau</span>
          </div>

          <button type="button" className={styles.passkeyBtn} onClick={handlePasskey}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 11a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17m3.839 1.132c.645-2.266.99-4.659.99-7.132A8 8 0 004 11m0 0a8 8 0 00.99 7.132" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Masuk dengan sidik jari / Face ID
          </button>
        </form>

        <div className={styles.footerNote}>
          Akses terbatas hanya untuk pegawai terdaftar via undangan.
        </div>
      </div>
    </div>
  );
};
