import React, { useEffect, useState } from 'react';
import { useSession } from '../auth/useSession';
import { useDashboardStore } from './state/reducer';
import styles from './Sidebar.module.css';

type ScrollSection = 'section-denah' | 'section-blower' | 'section-devices' | 'section-chart' | null;

export type SidebarTab =
  | 'monitoring'
  | 'reports'
  | 'account'
  | 'notifications'
  | 'users'
  | 'devices'
  | 'audit'
  | 'testing';

interface SidebarProps {
  activeTab: SidebarTab;
  onSelectTab: (tab: SidebarTab) => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const { user, logout } = useSession();
  const isOwner = user?.role === 'owner';

  // Track which scroll-section item is visually active
  const [activeSection, setActiveSection] = useState<ScrollSection>(null);

  const temperature = useDashboardStore((s) => s.temperature);
  const humidity = useDashboardStore((s) => s.humidity);
  const espOnline = useDashboardStore((s) => s.espOnline);
  const sensorOk = useDashboardStore((s) => s.sensorOk);

  const isHealthy = espOnline && sensorOk && temperature !== null;

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  const handleNavClick = (tab: SidebarTab) => {
    setActiveSection(null); // clear scroll-section highlight when switching tabs
    window.scrollTo({ top: 0, behavior: 'instant' });
    onSelectTab(tab);
    if (onCloseMobile) onCloseMobile();
  };

  const scrollToSection = (id: ScrollSection) => {
    if (!id) return;
    setActiveSection(id);
    if (onCloseMobile) onCloseMobile();
    if (activeTab !== 'monitoring') {
      onSelectTab('monitoring');
      requestAnimationFrame(() => {
        setTimeout(() => {
          const el = document.getElementById(id);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('targetHighlight');
            setTimeout(() => el.classList.remove('targetHighlight'), 1800);
          }
        }, 140);
      });
    } else {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('targetHighlight');
        setTimeout(() => el.classList.remove('targetHighlight'), 1800);
      }
    }
  };

  const handleLogout = () => {
    logout();
    window.location.href = '/';
  };

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {mobileOpen && <div className={styles.mobileBackdrop} onClick={onCloseMobile} />}

      <aside className={`${styles.sidebar} ${mobileOpen ? styles.sidebarMobileOpen : ''}`}>
        {/* 1. Header Brand & Navigasi */}
        <div className={styles.topSection}>
          <div className={styles.brand}>
            <div className={styles.brandLeft}>
              <img src="/logo.png" alt="Anggrek Astuti" className={styles.brandLogo} />
              <div className={styles.brandText}>
                <span className={styles.brandTitle}>Anggrek Astuti</span>
                <span className={styles.brandSub}>Greenhouse A • IoT System</span>
              </div>
            </div>

            {onCloseMobile && (
              <button
                className={styles.closeMobileBtn}
                onClick={onCloseMobile}
                aria-label="Tutup Menu"
                title="Tutup Menu"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            )}
          </div>

          {/* 2. Menu Navigasi Terkunci */}
          <nav className={styles.navSection}>
            <div className={styles.navGroupTitle}>NAVIGASI UTAMA</div>

            <button
              className={`${styles.navItem} ${activeTab === 'monitoring' && activeSection === null ? styles.navActive : ''}`}
              onClick={() => {
                handleNavClick('monitoring');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
              </svg>
              <span>Monitoring</span>
            </button>

            <button
              className={`${styles.navItem} ${activeSection === 'section-denah' ? styles.navActive : ''}`}
              onClick={() => scrollToSection('section-denah')}
            >
              <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
                <line x1="8" y1="2" x2="8" y2="18" />
                <line x1="16" y1="6" x2="16" y2="22" />
              </svg>
              <span>Denah Greenhouse</span>
            </button>

            <button
              className={`${styles.navItem} ${activeSection === 'section-blower' ? styles.navActive : ''}`}
              onClick={() => scrollToSection('section-blower')}
            >
              <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 12c0-3 2.5-5 5-5s2.5 2 2.5 5-2 5-5 5-2.5-2-2.5-5z" />
                <path d="M12 12c-3 0-5-2.5-5-5s2-2.5 5-2.5 5 2 5 5-2 2.5-5 2.5z" />
              </svg>
              <span>Kontrol Blower</span>
            </button>

            <button
              className={`${styles.navItem} ${activeSection === 'section-devices' ? styles.navActive : ''}`}
              onClick={() => scrollToSection('section-devices')}
            >
              <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="4" y="4" width="16" height="16" rx="2" />
                <rect x="9" y="9" width="6" height="6" />
                <line x1="9" y1="1" x2="9" y2="4" />
                <line x1="15" y1="1" x2="15" y2="4" />
                <line x1="9" y1="20" x2="9" y2="23" />
                <line x1="15" y1="20" x2="15" y2="23" />
                <line x1="20" y1="9" x2="23" y2="9" />
                <line x1="20" y1="14" x2="23" y2="14" />
                <line x1="1" y1="9" x2="4" y2="9" />
                <line x1="1" y1="14" x2="4" y2="14" />
              </svg>
              <span>Status Perangkat</span>
            </button>

            <button
              className={`${styles.navItem} ${activeSection === 'section-chart' ? styles.navActive : ''}`}
              onClick={() => scrollToSection('section-chart')}
            >
              <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
              </svg>
              <span>Grafik Tren 24 Jam</span>
            </button>

            <div className={styles.navGroupTitle}>LAPORAN & ANALISIS</div>

            <button
              className={`${styles.navItem} ${activeTab === 'reports' ? styles.navActive : ''}`}
              onClick={() => handleNavClick('reports')}
            >
              <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
              <span>Laporan & Rekap Suhu</span>
            </button>

            <div className={styles.navGroupTitle}>PENGATURAN SISTEM</div>

            <button
              className={`${styles.navItem} ${activeTab === 'account' ? styles.navActive : ''}`}
              onClick={() => handleNavClick('account')}
            >
              <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <span>Akun & Keamanan</span>
            </button>

            <button
              className={`${styles.navItem} ${activeTab === 'notifications' ? styles.navActive : ''}`}
              onClick={() => handleNavClick('notifications')}
            >
              <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>Notifikasi Pribadi</span>
            </button>

            {isOwner && (
              <>
                <button
                  className={`${styles.navItem} ${activeTab === 'users' ? styles.navActive : ''}`}
                  onClick={() => handleNavClick('users')}
                >
                  <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  <span>Kelola Pengguna</span>
                </button>

                <button
                  className={`${styles.navItem} ${activeTab === 'devices' ? styles.navActive : ''}`}
                  onClick={() => handleNavClick('devices')}
                >
                  <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="2" y="2" width="20" height="8" rx="2" ry="2" />
                    <rect x="2" y="14" width="20" height="8" rx="2" ry="2" />
                    <line x1="6" y1="6" x2="6.01" y2="6" />
                    <line x1="6" y1="18" x2="6.01" y2="18" />
                  </svg>
                  <span>Kelola Perangkat IoT</span>
                </button>

                <button
                  className={`${styles.navItem} ${activeTab === 'audit' ? styles.navActive : ''}`}
                  onClick={() => handleNavClick('audit')}
                >
                  <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="9 11 12 14 22 4" />
                    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                  </svg>
                  <span>Log Aktivitas & Audit</span>
                </button>

                <button
                  className={`${styles.navItem} ${activeTab === 'testing' ? styles.navActive : ''}`}
                  onClick={() => handleNavClick('testing')}
                >
                  <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                  </svg>
                  <span>Mode Testing</span>
                </button>
              </>
            )}
          </nav>

          {/* 3. Mini Live Telemetry Card */}
          <div className={styles.statusBox}>
            <div className={styles.statusHeader}>
              <span className={styles.statusTitle}>SENSOR LIVE</span>
              <span className={`${styles.liveDot} ${isHealthy ? styles.liveDotOk : styles.liveDotBad}`} />
            </div>
            <div className={styles.statusValues}>
              <span className={styles.statusTempVal}>
                {temperature !== null ? `${temperature.toFixed(1)}°C` : '--'}
              </span>
              <span className={styles.statusHumVal}>
                {humidity !== null ? `${humidity}% RH` : '--'}
              </span>
            </div>
          </div>
        </div>

        {/* 4. Profil Pengguna & Keluar */}
        <div className={styles.bottomSection}>
          <div className={styles.userCard}>
            <div className={styles.avatar}>
              {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
            </div>
            <div className={styles.userInfo}>
              <span className={styles.userName}>{user?.name || 'Pengguna'}</span>
              <span className={styles.userRole}>{user?.role || 'Operator'}</span>
            </div>
          </div>

          <button className={styles.logoutBtn} onClick={handleLogout}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span>Keluar Sesi</span>
          </button>
        </div>
      </aside>
    </>
  );
};
