import React, { useState } from 'react';
import { useSession } from '../auth/useSession';
import { ProfileCard } from './ProfileCard';
import { PasswordInput } from '../auth/PasswordInput';
import { api, MIN_PASSWORD_LEN, MAX_PASSWORD_LEN } from '../../lib/api';
import styles from './SettingsCard.module.css';
import { BASE_PATH } from '../../lib/config';

type Message = { text: string; isError: boolean };

const Notice: React.FC<{ msg: Message | null }> = ({ msg }) =>
  msg && (
    <p className={`${styles.notice} ${msg.isError ? styles.noticeError : ''}`} role={msg.isError ? 'alert' : 'status'}>
      {msg.text}
    </p>
  );

export const AccountSection: React.FC = () => {
  const { user, logout } = useSession();
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [msg, setMsg] = useState<Message | null>(null);
  const [sessionMsg, setSessionMsg] = useState<Message | null>(null);
  const [savingPass, setSavingPass] = useState(false);

  const [newUsername, setNewUsername] = useState('');
  const [usernamePass, setUsernamePass] = useState('');
  const [usernameMsg, setUsernameMsg] = useState<Message | null>(null);
  const [savingUsername, setSavingUsername] = useState(false);

  const handleUsernameChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUsername(true);
    setUsernameMsg(null);
    try {
      await api.changeUsername(newUsername, usernamePass);
      setUsernameMsg({ text: 'Username berhasil diganti. Pakai nama baru saat masuk.', isError: false });
      setNewUsername('');
      setUsernamePass('');
    } catch (err: any) {
      setUsernameMsg({ text: err.message || 'Gagal mengganti username', isError: true });
    } finally {
      setSavingUsername(false);
    }
  };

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
    <div className={styles.stack}>
      {user && <ProfileCard user={user} />}

      <form className={styles.card} onSubmit={handleUsernameChange}>
        <div>
          <h2 className={styles.title}>Ganti Username</h2>
          <p className={styles.hint}>3–20 karakter: huruf kecil, angka, titik, atau garis.</p>
        </div>
        <div className={styles.fields}>
          <div>
            <label className={styles.label} htmlFor="new-username">
              Username Baru
            </label>
            <input
              id="new-username"
              type="text"
              className={styles.input}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value.toLowerCase().trim())}
              placeholder={user?.username}
              pattern="[a-z0-9._\-]{3,20}"
              title="3–20 karakter: huruf, angka, titik, atau garis"
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="username"
              required
            />
          </div>
          <div>
            <label className={styles.label} htmlFor="username-password">
              Sandi Sekarang
            </label>
            <PasswordInput
              id="username-password"
              value={usernamePass}
              onChange={setUsernamePass}
              autoComplete="current-password"
              minLength={0}
              placeholder="Masukkan sandi"
            />
          </div>
        </div>
        <Notice msg={usernameMsg} />
        <button type="submit" className={styles.saveBtn} disabled={savingUsername}>
          {savingUsername ? 'Menyimpan...' : 'Simpan Username'}
        </button>
      </form>

      <form className={styles.card} onSubmit={handlePasswordChange}>
        <div>
          <h2 className={styles.title}>Ubah Sandi</h2>
          <p className={styles.hint}>
            Sandi baru {MIN_PASSWORD_LEN}–{MAX_PASSWORD_LEN} karakter. Perangkat lain akan otomatis keluar.
          </p>
        </div>
        <div className={styles.fields}>
          <div>
            <label className={styles.label} htmlFor="current-password">
              Sandi Sekarang
            </label>
            <PasswordInput
              id="current-password"
              value={currentPass}
              onChange={setCurrentPass}
              autoComplete="current-password"
              minLength={0}
              placeholder="Masukkan sandi"
            />
          </div>
          <div>
            <label className={styles.label} htmlFor="account-new-password">
              Sandi Baru
            </label>
            <PasswordInput id="account-new-password" value={newPass} onChange={setNewPass} autoComplete="new-password" />
          </div>
          <div>
            <label className={styles.label} htmlFor="account-confirm-password">
              Konfirmasi Sandi Baru
            </label>
            <PasswordInput
              id="account-confirm-password"
              value={confirmPass}
              onChange={setConfirmPass}
              autoComplete="new-password"
              placeholder="Ulangi sandi baru"
            />
          </div>
        </div>
        <Notice msg={msg} />
        <button type="submit" className={styles.saveBtn} disabled={savingPass}>
          {savingPass ? 'Menyimpan...' : 'Simpan Sandi'}
        </button>
      </form>

      <section className={styles.card}>
        <h2 className={styles.title}>Sesi Masuk</h2>
        <Notice msg={sessionMsg} />
        <div className={styles.rows}>
          <div className={styles.row}>
            <div>
              <div className={styles.rowTitle}>Perangkat lain</div>
              <p className={styles.hint}>Keluarkan akun ini dari browser atau ponsel lain.</p>
            </div>
            <button type="button" className={styles.dangerBtn} onClick={handleRevokeOtherSessions}>
              Keluarkan
            </button>
          </div>
          <div className={styles.row}>
            <div>
              <div className={styles.rowTitle}>Perangkat ini</div>
              <p className={styles.hint}>Keluar dan kembali ke halaman login.</p>
            </div>
            <button
              type="button"
              className={styles.dangerBtn}
              onClick={() => {
                logout();
                window.location.href = BASE_PATH;
              }}
            >
              Keluar
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
