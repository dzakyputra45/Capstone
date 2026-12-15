import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSession } from './useSession';
import { MIN_PASSWORD_LEN, MAX_PASSWORD_LEN } from '../../lib/api';
import styles from './LoginPage.module.css';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, isLoggedIn } = useSession();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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

          <Link to="/tamu" className={styles.guestBtn}>
            Masuk sebagai tamu
            <span>Lihat suhu greenhouse tanpa akun</span>
          </Link>
        </form>

        <div className={styles.footerNote}>
          Akun hanya untuk pegawai terdaftar via undangan.
        </div>
      </div>
    </div>
  );
};
