import React, { useEffect, useState } from 'react';
import { api, type User } from '../../lib/api';
import type { Role } from '../../lib/schemas';
import styles from './UsersSection.module.css';

const ROLE_LABELS: Record<Role, string> = {
  owner: 'Owner',
  operator: 'Operator',
  pengamat: 'Pengamat',
};

const roleBadgeClass: Record<Role, string> = {
  owner: styles.badgeOwner,
  operator: styles.badgeOperator,
  pengamat: styles.badgePengamat,
};

export const UsersSection: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  // Invite Form
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('operator');
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [tempPass, setTempPass] = useState<{ userId: string; password: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getUsers()
      .then((list) => {
        if (!cancelled) setUsers(list);
      })
      .catch((err: any) => {
        if (!cancelled) setActionError(err.message || 'Gagal memuat daftar pengguna');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    try {
      const url = await api.inviteUser(inviteName, inviteUsername, inviteRole);
      setInviteUrl(url);
      setInviteName('');
      setInviteUsername('');
    } catch (err: any) {
      setActionError(err.message || 'Gagal membuat undangan');
    }
  };

  const handleToggleActive = async (targetUser: User) => {
    setActionError(null);
    try {
      const updated = await api.toggleUserActive(targetUser.id);
      setUsers(updated);
    } catch (err: any) {
      setActionError(err.message);
    }
  };

  const handleResetPassword = async (targetUser: User) => {
    if (!window.confirm(`Buat sandi sementara untuk ${targetUser.name}? Sandi lamanya tidak akan berlaku lagi.`)) return;
    setActionError(null);
    setTempPass(null);
    try {
      const password = await api.createTempPassword(targetUser.id);
      setTempPass({ userId: targetUser.id, password });
    } catch (err: any) {
      setActionError(err.message);
    }
  };

  const handleChangeRole = async (userId: string, newRole: Role) => {
    setActionError(null);
    try {
      const updated = await api.changeUserRole(userId, newRole);
      setUsers(updated);
    } catch (err: any) {
      setActionError(err.message);
    }
  };

  return (
    <div className={styles.section}>
      {/* ── Top Bar ── */}
      <div className={styles.topBar}>
        <div>
          <div className={styles.heading}>Manajemen Pengguna</div>
          <div className={styles.subheading}>Kelola staf, hak akses, dan tautan undangan masuk.</div>
        </div>
        <button
          className={styles.inviteToggleBtn}
          onClick={() => {
            setShowInviteForm(!showInviteForm);
            setInviteUrl(null);
            setActionError(null);
          }}
        >
          {showInviteForm ? '✕ Batal' : '+ Undang Pegawai'}
        </button>
      </div>

      {/* ── Error Banner ── */}
      {actionError && (
        <div className={styles.errorBanner}>
          ⚠ {actionError}
        </div>
      )}

      {/* ── Invite Form ── */}
      {showInviteForm && (
        <form className={styles.inviteFormWrap} onSubmit={handleCreateInvite}>
          <div className={styles.inviteFormTitle}>
            Buat Undangan Masuk
            <span>Tautan berlaku sekali pakai selama 48 jam</span>
          </div>

          <div className={styles.fieldsGrid}>
            <input
              className={styles.input}
              type="text"
              placeholder="Nama lengkap pegawai"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              required
            />
            <input
              className={styles.input}
              type="text"
              placeholder="Username, contoh: budi"
              title="3–20 karakter: huruf, angka, titik, atau garis"
              pattern="[a-z0-9._\-]{3,20}"
              autoCapitalize="none"
              spellCheck={false}
              value={inviteUsername}
              onChange={(e) => setInviteUsername(e.target.value.toLowerCase().trim())}
              required
            />
          </div>

          <div className={styles.roleRow}>
            <label className={styles.roleLabel}>Pilih Peran:</label>
            <select
              className={styles.select}
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as Role)}
            >
              <option value="operator">Operator — Kontrol blower & timer</option>
              <option value="pengamat">Pengamat — Hanya baca & monitoring</option>
              <option value="owner">Owner — Hak akses penuh</option>
            </select>
            <button type="submit" className={styles.submitBtn}>
              Generate Tautan
            </button>
          </div>

          {inviteUrl && (
            <div className={styles.inviteResult}>
              <div className={styles.inviteResultLabel}>✓ Tautan Undangan Siap Dikirim</div>
              <input
                className={styles.inviteResultInput}
                type="text"
                readOnly
                value={inviteUrl}
                onClick={(e) => (e.target as HTMLInputElement).select()}
              />
              <div className={styles.inviteResultNote}>
                Salin tautan di atas dan kirimkan kepada pegawai. Berlaku selama 48 jam.
              </div>
            </div>
          )}
        </form>
      )}

      {/* ── Users List ── */}
      <div className={styles.listLabel}>
        {loading ? 'Memuat daftar pengguna...' : `Daftar Pengguna (${users.length} akun)`}
      </div>

      <div className={styles.userList}>
        {users.map((u) => (
          <div
            key={u.id}
            className={`${styles.userRow} ${!u.isActive ? styles.userRowInactive : ''}`}
          >
            {/* Avatar + Info */}
            <div className={styles.userMeta}>
              <div className={`${styles.avatar} ${!u.isActive ? styles.avatarInactive : ''}`}>
                {u.name.charAt(0).toUpperCase()}
              </div>
              <div className={styles.userInfo}>
                <div className={styles.userName}>{u.name}</div>
                <div className={styles.userEmail}>{u.username}</div>
              </div>
              <span className={`${styles.roleBadge} ${roleBadgeClass[u.role]}`}>
                {ROLE_LABELS[u.role]}
              </span>
            </div>

            {/* Actions */}
            <div className={styles.userActions}>
              <select
                className={styles.roleSelect}
                value={u.role}
                onChange={(e) => handleChangeRole(u.id, e.target.value as Role)}
              >
                <option value="owner">Owner</option>
                <option value="operator">Operator</option>
                <option value="pengamat">Pengamat</option>
              </select>

              {u.role !== 'owner' && u.isActive && (
                <button className={styles.resetBtn} onClick={() => handleResetPassword(u)}>
                  Reset sandi
                </button>
              )}

              <button
                className={u.isActive ? styles.deactivateBtn : styles.activateBtn}
                onClick={() => handleToggleActive(u)}
              >
                {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
              </button>
            </div>

            {tempPass?.userId === u.id && (
              <div className={`${styles.inviteResult} ${styles.resetResult}`} role="status">
                <div className={styles.inviteResultLabel}>✓ Sandi sementara untuk {u.name}</div>
                <input
                  className={styles.inviteResultInput}
                  type="text"
                  readOnly
                  aria-label={`Sandi sementara ${u.name}`}
                  value={tempPass.password}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                />
                <div className={styles.inviteResultNote}>
                  Berikan langsung ke {u.name}. Hanya tampil sekali ini. Setelah masuk, minta {u.name} menggantinya di
                  menu Akun.
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
