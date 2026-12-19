import React, { useEffect, useState } from 'react';
import { api, type User } from '../../lib/api';
import type { Role } from '../../lib/schemas';
import { AvatarContent } from '../../components/AvatarContent';
import { useSession } from '../auth/useSession';
import card from './SettingsCard.module.css';
import styles from './UsersSection.module.css';
import { ROLE, ROLES, ROLE_LABEL } from '../../lib/schemas';

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

export const UsersSection: React.FC = () => {
  const { user: currentUser } = useSession();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [tempPass, setTempPass] = useState<{ userId: string; password: string } | null>(null);

  const [showInvite, setShowInvite] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>(ROLE.PEGAWAI);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getUsers()
      .then((list) => {
        if (!cancelled) setUsers(list);
      })
      .catch((err: unknown) => {
        if (!cancelled) setListError(errorText(err, 'Gagal memuat daftar pengguna'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const closeInvite = () => {
    setShowInvite(false);
    setInviteUrl(null);
    setInviteError(null);
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    setInviteUrl(null);
    setInviting(true);
    try {
      setInviteUrl(await api.inviteUser(inviteName, inviteUsername, inviteRole));
      setInviteName('');
      setInviteUsername('');
    } catch (err) {
      setInviteError(errorText(err, 'Gagal membuat undangan'));
    } finally {
      setInviting(false);
    }
  };

  const updateList = async (request: Promise<User[]>, fallback: string) => {
    setListError(null);
    try {
      setUsers(await request);
    } catch (err) {
      setListError(errorText(err, fallback));
    }
  };

  const handleDelete = (target: User) => {
    const ask = `Hapus akun ${target.name} (@${target.username}) secara permanen? Akun ini langsung keluar dan tidak bisa dipulihkan. Kalau hanya ingin menghentikan sementara, pakai Nonaktifkan.`;
    if (!window.confirm(ask)) return;
    if (tempPass?.userId === target.id) setTempPass(null);
    updateList(api.deleteUser(target.id), 'Gagal menghapus pengguna');
  };

  const handleResetPassword = async (target: User) => {
    if (!window.confirm(`Buat sandi sementara untuk ${target.name}? Sandi lamanya tidak akan berlaku lagi.`)) return;
    setListError(null);
    setTempPass(null);
    try {
      setTempPass({ userId: target.id, password: await api.createTempPassword(target.id) });
    } catch (err) {
      setListError(errorText(err, 'Gagal membuat sandi sementara'));
    }
  };

  return (
    <div className={card.stack}>
      {showInvite && (
        <form className={card.card} onSubmit={handleCreateInvite}>
          <div className={styles.header}>
            <div>
              <h2 className={card.title}>Undang Pegawai</h2>
              <p className={card.hint}>Tautan undangan berlaku 48 jam dan hanya bisa dipakai sekali.</p>
            </div>
            <button type="button" className={card.plainBtn} onClick={closeInvite}>
              Tutup
            </button>
          </div>

          <div className={card.fields}>
            <div>
              <label className={card.label} htmlFor="invite-name">
                Nama Lengkap
              </label>
              <input
                id="invite-name"
                type="text"
                className={card.input}
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                maxLength={60}
                autoComplete="off"
                autoFocus
                required
              />
            </div>
            <div>
              <label className={card.label} htmlFor="invite-username">
                Username
              </label>
              <input
                id="invite-username"
                type="text"
                className={card.input}
                value={inviteUsername}
                onChange={(e) => setInviteUsername(e.target.value.toLowerCase().trim())}
                placeholder="Contoh: budi"
                title="3–20 karakter: huruf, angka, titik, atau garis"
                pattern="[a-z0-9._\-]{3,20}"
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                required
              />
            </div>
            <div>
              <label className={card.label} htmlFor="invite-role">
                Peran
              </label>
              <select
                id="invite-role"
                className={card.input}
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as Role)}
              >
                <option value="pegawai">Pegawai</option>
                <option value="owner">Owner</option>
              </select>
              <p className={card.hint}>
                {inviteRole === ROLE.OWNER ? 'Bisa memakai semua fitur.' : 'Bisa mengatur blower dan timer.'}
              </p>
            </div>
          </div>

          {inviteError && (
            <p className={`${card.notice} ${card.noticeError}`} role="alert">
              {inviteError}
            </p>
          )}

          <button type="submit" className={card.saveBtn} disabled={inviting}>
            {inviting ? 'Membuat...' : 'Buat Tautan Undangan'}
          </button>

          {inviteUrl && (
            <div className={styles.result} role="status">
              <label className={card.notice} htmlFor="invite-url">
                Tautan undangan siap dikirim
              </label>
              <input
                id="invite-url"
                className={styles.resultValue}
                type="text"
                readOnly
                value={inviteUrl}
                onFocus={(e) => e.target.select()}
              />
              <p className={card.hint}>Salin dan kirimkan ke orangnya. Sandi dibuat sendiri lewat tautan ini.</p>
            </div>
          )}
        </form>
      )}

      <section className={card.card}>
        <div className={styles.header}>
          <div>
            <h2 className={card.title}>Daftar Akun</h2>
            <p className={card.hint}>
              {loading
                ? 'Memuat daftar akun...'
                : users.length > 0
                  ? `${users.length} akun terdaftar`
                  : 'Daftar belum bisa ditampilkan. Muat ulang halaman untuk mencoba lagi.'}
            </p>
          </div>
          {!showInvite && (
            <button type="button" className={card.saveBtn} onClick={() => setShowInvite(true)}>
              Undang Pegawai
            </button>
          )}
        </div>

        {listError && (
          <p className={`${card.notice} ${card.noticeError}`} role="alert">
            {listError}
          </p>
        )}

        <ul className={styles.list}>
          {users.map((u) => (
            <li key={u.id} className={styles.row}>
              <div className={styles.person}>
                <div className={`${styles.avatar} ${u.isActive ? '' : styles.avatarInactive}`} aria-hidden="true">
                  <AvatarContent name={u.name} photo={u.photo} />
                </div>
                <div className={styles.identity}>
                  <div className={`${styles.name} ${u.isActive ? '' : styles.nameInactive}`}>{u.name}</div>
                  <div className={styles.username}>
                    @{u.username}
                    {!u.isActive && ' (nonaktif, tidak bisa masuk)'}
                  </div>
                </div>
              </div>

              <div className={styles.actions}>
                <select
                  className={styles.roleSelect}
                  aria-label={`Peran ${u.name}`}
                  value={u.role}
                  onChange={(e) => updateList(api.changeUserRole(u.id, e.target.value as Role), 'Gagal mengubah peran')}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                  ))}
                </select>
                {u.role !== ROLE.OWNER && u.isActive && (
                  <button type="button" className={card.plainBtn} onClick={() => handleResetPassword(u)}>
                    Reset sandi
                  </button>
                )}
                <button
                  type="button"
                  className={u.isActive ? card.dangerBtn : card.plainBtn}
                  onClick={() => updateList(api.toggleUserActive(u.id), 'Gagal mengubah status akun')}
                >
                  {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
                {u.id !== currentUser?.id && (
                  <button type="button" className={card.dangerBtn} onClick={() => handleDelete(u)}>
                    Hapus
                  </button>
                )}
              </div>

              {tempPass?.userId === u.id && (
                <div className={styles.result} role="status">
                  <label className={card.notice} htmlFor="temp-password">
                    Sandi sementara untuk {u.name}
                  </label>
                  <input
                    id="temp-password"
                    className={styles.resultValue}
                    type="text"
                    readOnly
                    value={tempPass.password}
                    onFocus={(e) => e.target.select()}
                  />
                  <p className={card.hint}>
                    Hanya tampil sekali ini. Berikan langsung ke {u.name}, lalu minta menggantinya di menu Akun.
                  </p>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
