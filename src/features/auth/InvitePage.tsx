import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, MIN_PASSWORD_LEN, MAX_PASSWORD_LEN, type User } from '../../lib/api';
import styles from './InvitePage.module.css';

interface InvitePayload {
  token: string;
  name: string;
  email: string;
  role: 'owner' | 'operator' | 'pengamat';
  createdAt: number;
  used: boolean;
}

export const InvitePage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [invite, setInvite] = useState<InvitePayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!token) {
      setErrorMsg('Tautan undangan tidak lengkap.');
      return;
    }

    const raw = localStorage.getItem('invite_' + token);
    if (!raw) {
      setErrorMsg('Tautan undangan tidak ditemukan atau sudah tidak berlaku.');
      return;
    }

    try {
      const parsed: InvitePayload = JSON.parse(raw);
      // Validasi 48 jam
      const isExpired = Date.now() - parsed.createdAt > 48 * 60 * 60 * 1000;
      if (isExpired) {
        setErrorMsg('Tautan undangan telah kedaluwarsa (masa berlaku 48 jam).');
        return;
      }
      if (parsed.used) {
        setErrorMsg('Tautan undangan ini sudah pernah digunakan.');
        return;
      }
      setInvite(parsed);
    } catch {
      setErrorMsg('Format data undangan rusak.');
    }
  }, [token]);

  const handleSubmit = (e: React.FormEvent) => {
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

    // Buat user baru
    const users: User[] = api.getUsers();
    const newUser: User = {
      id: 'u-' + Date.now(),
      name: invite.name,
      email: invite.email,
      role: invite.role,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    users.push(newUser);
    localStorage.setItem('aa_users', JSON.stringify(users));
    api.setUserPassword(invite.email, password);

    // Tandai token used
    invite.used = true;
    localStorage.setItem('invite_' + token, JSON.stringify(invite));

    api.addAudit(invite.email, 'INVITE_ACCEPTED', `Akun dibuat via undangan dengan peran ${invite.role}`);
    setSuccess(true);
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

        {errorMsg ? (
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
              Silakan login menggunakan email <strong>{invite?.email}</strong> dan sandi yang baru Anda buat.
            </p>
            <button className={styles.submitBtn} onClick={() => navigate('/')}>
              Ke Halaman Login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.inviteInfo}>
              <div>Nama: <strong>{invite?.name}</strong></div>
              <div>Email: <strong>{invite?.email}</strong></div>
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

            <button type="submit" className={styles.submitBtn}>
              Aktifkan Akun & Selesai
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
