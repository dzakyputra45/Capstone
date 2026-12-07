import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTelemetry } from '../../hooks/useTelemetry';
import { useSession } from '../auth/useSession';
import { RequireRole } from '../auth/RequireRole';
import { Sidebar, type SidebarTab } from './Sidebar';
import { Header } from './Header';
import { AlertBanner } from './AlertBanner';
import { HeroCard } from './HeroCard';
import { PlanCard } from './PlanCard';
import { BlowerCard } from './BlowerCard';
import { DevicesCard } from './DevicesCard';
import { ChartCard } from './ChartCard';
import { NotifDrawer } from './notifications/NotifDrawer';

import { ReportSection } from '../settings/ReportSection';
import { AccountSection } from '../settings/AccountSection';
import { NotificationSection } from '../settings/NotificationSection';
import { UsersSection } from '../settings/UsersSection';
import { DevicesSection } from '../settings/DevicesSection';
import { AuditLogSection } from '../settings/AuditLogSection';
import { TestingSection } from '../settings/TestingSection';

import styles from './Dashboard.module.css';

/* Dynamic page title lookup */
const PAGE_TITLES: Record<SidebarTab, string> = {
  monitoring: 'Monitoring Greenhouse A',
  reports: 'Laporan & Rekap Suhu',
  account: 'Akun & Keamanan',
  notifications: 'Notifikasi Pribadi',
  users: 'Kelola Pengguna',
  devices: 'Kelola Perangkat IoT',
  audit: 'Log Aktivitas & Audit',
  testing: 'Mode Testing & Diagnostik',
};

export const Dashboard: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as SidebarTab) || 'monitoring';
  const { logout } = useSession();

  // --- Mobile sidebar drawer state ---
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const handleMobileLogout = () => {
    logout();
    window.location.href = '/';
  };

  const handleSelectTab = (tab: SidebarTab) => {
    // Scroll instan ke puncak agar tampilan baru dimulai rapi dari atas tanpa lonjakan
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (tab === 'monitoring') {
      setSearchParams({});
    } else {
      setSearchParams({ tab });
    }
  };

  const handleGoToSection = (sectionId: string) => {
    if (activeTab !== 'monitoring') {
      setSearchParams({});
      requestAnimationFrame(() => {
        setTimeout(() => {
          const el = document.getElementById(sectionId);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('targetHighlight');
            setTimeout(() => el.classList.remove('targetHighlight'), 1800);
          }
        }, 140);
      });
    } else {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('targetHighlight');
        setTimeout(() => el.classList.remove('targetHighlight'), 1800);
      }
    }
  };

  // Dynamic page title based on active tab
  const pageTitle = PAGE_TITLES[activeTab] || 'Monitoring Greenhouse A';

  // Inisialisasi simulator/koneksi telemetri
  useTelemetry();

  return (
    <div className={styles.dashboardLayout}>
      {/* Sidebar Navigasi Utama Terkunci (Locked) di Sebelah Kiri */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Konten Utama di Sebelah Kanan */}
      <div className={styles.wrapper}>
        {/* 1. Header (Selalu Konsisten & Terkunci di Atas) */}
        <div className={`${styles.fullWidth} animCardStagger`} style={{ '--card-i': 0 } as React.CSSProperties}>
          <Header
            pageTitle={pageTitle}
            onToggleMobileMenu={() => setMobileSidebarOpen(true)}
          />
        </div>

        {/* 2. AlertBanner (Kondisional, muncul saat monitoring atau alert kritis) */}
        {activeTab === 'monitoring' && (
          <div className={styles.fullWidth}>
            <AlertBanner />
          </div>
        )}

        {/* 3. Tampilan Halaman yang Berubah Sesuai Menu Sidebar */}

        {/* A. HALAMAN MONITORING UTAMA */}
        {activeTab === 'monitoring' && (
          <main key="monitoring-main" className={`${styles.grid} ${styles.tabPane}`}>
            {/* Hero Card */}
            <div className={`${styles.fullWidth} animCardStagger`} style={{ '--card-i': 1 } as React.CSSProperties}>
              <HeroCard />
            </div>

            {/* Denah & Blower */}
            <div id="section-denah" className={`${styles.gridCol} animCardStagger`} style={{ '--card-i': 2 } as React.CSSProperties}>
              <PlanCard />
            </div>

            <div id="section-blower" className={`${styles.gridCol} animCardStagger`} style={{ '--card-i': 3 } as React.CSSProperties}>
              <BlowerCard />
            </div>

            {/* Status Perangkat */}
            <div id="section-devices" className={`${styles.fullWidth} animCardStagger`} style={{ '--card-i': 4 } as React.CSSProperties}>
              <DevicesCard />
            </div>

            {/* Grafik Tren */}
            <div id="section-chart" className={`${styles.fullWidth} animCardStagger`} style={{ '--card-i': 5 } as React.CSSProperties}>
              <ChartCard onOpenReports={() => handleSelectTab('reports')} />
            </div>
          </main>
        )}

        {/* B. HALAMAN LAPORAN & REKAP SUHU */}
        {activeTab === 'reports' && (
          <div key="reports-pane" className={`${styles.viewCard} ${styles.tabPane}`}>
            <ReportSection onBackToChart={() => handleGoToSection('section-chart')} />
          </div>
        )}

        {/* C. HALAMAN AKUN & KEAMANAN */}
        {activeTab === 'account' && (
          <div key="account-pane" className={`${styles.viewCard} ${styles.tabPane}`}>
            <AccountSection />
          </div>
        )}

        {/* D. HALAMAN NOTIFIKASI PRIBADI */}
        {activeTab === 'notifications' && (
          <div key="notif-pane" className={`${styles.viewCard} ${styles.tabPane}`}>
            <NotificationSection />
          </div>
        )}

        {/* E. HALAMAN KELOLA PENGGUNA (OWNER) */}
        {activeTab === 'users' && (
          <RequireRole allowedRoles={['owner']}>
            <div key="users-pane" className={`${styles.viewCard} ${styles.tabPane}`}>
              <UsersSection />
            </div>
          </RequireRole>
        )}

        {/* F. HALAMAN KELOLA PERANGKAT IOT (OWNER) */}
        {activeTab === 'devices' && (
          <RequireRole allowedRoles={['owner']}>
            <div key="devices-pane" className={`${styles.viewCard} ${styles.tabPane}`}>
              <DevicesSection />
            </div>
          </RequireRole>
        )}

        {/* G. HALAMAN LOG AUDIT (OWNER) */}
        {activeTab === 'audit' && (
          <RequireRole allowedRoles={['owner']}>
            <div key="audit-pane" className={`${styles.viewCard} ${styles.tabPane}`}>
              <AuditLogSection />
            </div>
          </RequireRole>
        )}

        {/* H. HALAMAN MODE TESTING (OWNER) */}
        {activeTab === 'testing' && (
          <RequireRole allowedRoles={['owner']}>
            <div key="testing-pane" className={`${styles.viewCard} ${styles.tabPane}`}>
              <TestingSection />
            </div>
          </RequireRole>
        )}

        {/* NotifDrawer component */}
        <NotifDrawer />

        {/* Mobile Bottom Navigation (Monitoring | Laporan | Pengaturan | Keluar) */}
        <nav className={styles.bottomNav}>
          <button
            className={`${styles.navBtn} ${activeTab === 'monitoring' ? styles.navActive : ''}`}
            onClick={() => handleSelectTab('monitoring')}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
            </svg>
            <span>Monitoring</span>
          </button>

          <button
            className={`${styles.navBtn} ${activeTab === 'reports' ? styles.navActive : ''}`}
            onClick={() => handleSelectTab('reports')}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
            </svg>
            <span>Laporan</span>
          </button>

          <button
            className={`${styles.navBtn} ${['account', 'notifications', 'users', 'devices', 'audit', 'testing'].includes(activeTab) ? styles.navActive : ''}`}
            onClick={() => handleSelectTab('account')}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span>Pengaturan</span>
          </button>

          {/* Tombol Keluar — tampil di semua peran */}
          <button
            className={`${styles.navBtn} ${styles.navLogoutBtn}`}
            onClick={handleMobileLogout}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span>Keluar</span>
          </button>
        </nav>
      </div>
    </div>
  );
};
