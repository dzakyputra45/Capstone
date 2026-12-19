import React, { useEffect, useState } from 'react';
import { useDashboardStore } from './state/reducer';
import { useSession } from '../auth/useSession';
import styles from './Header.module.css';
import { assetUrl, BASE_PATH } from '../../lib/config';

interface HeaderProps {
  pageTitle?: string;
  onToggleMobileMenu?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ pageTitle = 'Monitoring Greenhouse A', onToggleMobileMenu }) => {
  const { logout } = useSession();
  const espOnline = useDashboardStore((s) => s.espOnline);
  const sensorOk = useDashboardStore((s) => s.sensorOk);
  const temperature = useDashboardStore((s) => s.temperature);
  const lastUpdate = useDashboardStore((s) => s.lastUpdateSecondsAgo);
  const notifications = useDashboardStore((s) => s.notifications);
  const toggleNotifDrawer = useDashboardStore((s) => s.toggleNotifDrawer);

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Theme toggle
  const [isDark, setIsDark] = useState(() => {
    const saved = localStorage.getItem('aa_theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    const theme = isDark ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('aa_theme', theme);
  }, [isDark]);

  const isHealthy = espOnline && sensorOk && temperature !== null;
  let statusText = '';
  if (!espOnline) {
    statusText = 'Alat utama belum terhubung';
  } else if (!sensorOk || temperature === null) {
    statusText = 'Alat terhubung, sensor belum terbaca';
  } else {
    statusText = `Alat aktif, sensor aktif, diperbarui ${lastUpdate} dtk lalu`;
  }

  return (
    <header className={styles.header}>
      <div className={styles.left}>
        {/* Tombol Hamburger Menu untuk layar HP/Tablet */}
        {onToggleMobileMenu && (
          <button
            className={styles.mobileMenuBtn}
            onClick={onToggleMobileMenu}
            aria-label="Buka Menu Navigasi"
            title="Buka Menu Navigasi"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
        )}

        <div className={styles.titleRow}>
          <img src={assetUrl('logo.png')} alt="Anggrek Astuti" className={styles.brandLogo} />
          <h1 className={styles.title}>{pageTitle}</h1>
        </div>

        <div className={styles.chip}>
          <span className={`${styles.statusDot} ${isHealthy ? styles.dotGreen : styles.dotRed} animStatusPulse`} />
          <span className={styles.chipText}>{statusText}</span>
        </div>
      </div>

      <div className={styles.right}>
        {/* Theme Toggle */}
        <button
          className={styles.themeBtn}
          onClick={() => setIsDark((d) => !d)}
          aria-label={isDark ? 'Mode Terang' : 'Mode Gelap'}
          title={isDark ? 'Mode Terang' : 'Mode Gelap'}
        >
          {isDark ? (
            /* Sun icon – switch to light */
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="5" />
              <line x1="12" y1="1" x2="12" y2="3" />
              <line x1="12" y1="21" x2="12" y2="23" />
              <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
              <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
              <line x1="1" y1="12" x2="3" y2="12" />
              <line x1="21" y1="12" x2="23" y2="12" />
              <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
              <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
            </svg>
          ) : (
            /* Moon icon – switch to dark */
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>

        {/* Bell Notifikasi */}
        <button
          className={styles.bellBtn}
          onClick={toggleNotifDrawer}
          aria-label="Notifikasi"
          title="Notifikasi"
        >
          <svg className={styles.bellIcon} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {unreadCount > 0 && (
            <span className={`${styles.badge} animBadgePop`}>
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {/* Tombol Keluar */}
        <button
          className={styles.logoutHeaderBtn}
          onClick={() => {
            logout();
            window.location.href = BASE_PATH;
          }}
          aria-label="Keluar Akun"
          title="Keluar Akun"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          <span className={styles.logoutHeaderText}>Keluar</span>
        </button>
      </div>
    </header>
  );
};
