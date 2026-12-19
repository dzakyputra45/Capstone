import React, { useRef, useState } from 'react';
import { api, type User } from '../../lib/api';
import { AvatarContent } from '../../components/AvatarContent';
import styles from './ProfileCard.module.css';
import { PHOTO_MAX_CHARS, PHOTO_TYPES } from '../../lib/config';
import { ROLE, ROLE_LABEL } from '../../lib/schemas';

const PHOTO_SIZE = 144;

/** Memotong bagian tengah gambar menjadi persegi kecil, supaya ringan disimpan. */
async function shrinkPhoto(file: File): Promise<string> {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) {
    throw new Error('Pilih foto berformat JPG, PNG, atau WEBP.');
  }
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('File ini bukan gambar yang bisa dibaca. Pilih JPG atau PNG.');
  });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PHOTO_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  image.close();
  // Kualitas diturunkan sampai muat di batas server
  for (let quality = 0.85; quality > 0.3; quality -= 0.15) {
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= PHOTO_MAX_CHARS) return data;
  }
  throw new Error('Foto terlalu rumit untuk dikecilkan. Pilih foto lain.');
}

export const ProfileCard: React.FC<{ user: User }> = ({ user }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (getPhoto: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    try {
      await api.changePhoto(await getPhoto());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan foto');
    } finally {
      setBusy(false);
    }
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // supaya file yang sama bisa dipilih lagi
    if (file) save(() => shrinkPhoto(file));
  };

  const since = new Date(user.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <section className={styles.card} aria-label="Profil Pengguna">
      <div className={styles.avatar}>
        <AvatarContent name={user.name} photo={user.photo} />
      </div>

      <div className={styles.identity}>
        <h2 className={styles.name}>{user.name}</h2>
        <p className={styles.username}>@{user.username}</p>

        <div className={styles.actions}>
          <button type="button" className={styles.primaryBtn} disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? 'Menyimpan...' : user.photo ? 'Ganti Foto' : 'Tambah Foto'}
          </button>
          {user.photo && (
            <button type="button" className={styles.removeBtn} disabled={busy} onClick={() => save(async () => null)}>
              Hapus Foto
            </button>
          )}
          <input ref={fileRef} type="file" accept={PHOTO_TYPES.join(',')} onChange={handleFile} aria-label="Pilih foto profil" hidden />
        </div>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>

      <dl className={styles.facts}>
        <div>
          <dt>Peran</dt>
          <dd>{ROLE_LABEL[user.role]}</dd>
        </div>
        <div>
          <dt>Akses</dt>
          <dd>{user.role === ROLE.OWNER ? 'Semua fitur' : 'Monitoring, blower, dan timer'}</dd>
        </div>
        {/* Akun owner bawaan memakai tanggal isian, bukan tanggal pendaftaran asli */}
        {user.id !== 'u-1' && (
          <div>
            <dt>Terdaftar sejak</dt>
            <dd>{since}</dd>
          </div>
        )}
      </dl>
    </section>
  );
};
