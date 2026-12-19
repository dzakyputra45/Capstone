import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSession } from './useSession';
import { MAX_PASSWORD_LEN } from '../../lib/api';
import { PasswordInput } from './PasswordInput';
import { InstallAppButton } from './InstallAppButton';
import styles from './LoginPage.module.css';
import { assetUrl } from '../../lib/config';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, isLoggedIn } = useSession();

  const [username, setUsername] = useState('');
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

    if (password.length > MAX_PASSWORD_LEN) {
      setErrorMsg(`Sandi maksimal ${MAX_PASSWORD_LEN} karakter.`);
      return;
    }

    setLoading(true);

    try {
      await login(username, password, keepLoggedIn);
      navigate('/dashboard');
    } catch (err: any) {
      setErrorMsg(err.message || 'Username atau sandi salah');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.header}>
          <div className={styles.logoBadge}>
            <img src={assetUrl('logo.png')} alt="Logo Anggrek Astuti" className={styles.logoImg} />
          </div>
          <h1 className={styles.title}>Anggrek Astuti</h1>
          <p className={styles.subtitle}>Sistem Pemantauan & Kontrol Greenhouse</p>
        </div>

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

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <label className={styles.label} htmlFor="password">
                Sandi
              </label>
              <Link to="/lupa-sandi" state={{ username }} className={styles.forgotBtn}>
                Lupa sandi?
              </Link>
            </div>
            <PasswordInput
              id="password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
              minLength={1}
              placeholder="Masukkan sandi"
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

        <InstallAppButton />

        <div className={styles.footerNote}>
          Akun hanya untuk pegawai terdaftar via undangan.
        </div>
      </div>
    </div>
  );
};
