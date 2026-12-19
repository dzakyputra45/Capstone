import React, { useId, useState } from 'react';
import { promptInstall, usePwaInstall } from '../../hooks/usePwaInstall';
import styles from './LoginPage.module.css';

const openedAsApp = () => window.matchMedia('(display-mode: standalone)').matches;

/** Tombol pasang Anggria. Tidak tampil bila sudah dibuka sebagai aplikasi atau browser tidak mendukung. */
export const InstallAppButton: React.FC = () => {
  const mode = usePwaInstall();
  const [showSteps, setShowSteps] = useState(false);
  const stepsId = useId();

  if (mode === 'none') return null;

  if (mode === 'installed') {
    if (openedAsApp()) return null;
    return (
      <p className={styles.installNote} role="status">
        Anggria sudah terpasang. Buka dari ikonnya di layar utama.
      </p>
    );
  }

  if (mode === 'prompt') {
    return (
      <button type="button" className={styles.installBtn} onClick={() => promptInstall()}>
        <DownloadIcon />
        Pasang aplikasi Anggria
      </button>
    );
  }

  return (
    <div className={styles.installWrap}>
      <button
        type="button"
        className={styles.installBtn}
        aria-expanded={showSteps}
        aria-controls={stepsId}
        onClick={() => setShowSteps((v) => !v)}
      >
        <DownloadIcon />
        Pasang aplikasi Anggria
      </button>
      {showSteps && (
        <ol id={stepsId} className={styles.installSteps}>
          <li>
            Ketuk tombol <strong>Bagikan</strong> <ShareIcon /> di Safari.
          </li>
          <li>
            Pilih <strong>Tambahkan ke Layar Utama</strong>.
          </li>
          <li>
            Ketuk <strong>Tambah</strong>. Ikon Anggria muncul di layar utama.
          </li>
        </ol>
      )}
    </div>
  );
};

const DownloadIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12" />
    <path d="m7 10 5 5 5-5" />
    <path d="M5 21h14" />
  </svg>
);

// Bentuk ikon Bagikan di Safari, supaya mudah dicari di layar
const ShareIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="ikon kotak dengan panah ke atas" role="img" className={styles.inlineIcon}>
    <path d="M12 15V3" />
    <path d="m8 7 4-4 4 4" />
    <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
  </svg>
);
