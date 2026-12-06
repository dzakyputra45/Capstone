import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../auth/useSession';
import { AccountSection } from './AccountSection';
import { NotificationSection } from './NotificationSection';
import { UsersSection } from './UsersSection';
import { DevicesSection } from './DevicesSection';
import { AuditLogSection } from './AuditLogSection';
import { ReportSection } from './ReportSection';
import { TestingSection } from './TestingSection';
import styles from './SettingsPage.module.css';

type SectionKey = 'account' | 'notifications' | 'reports' | 'users' | 'devices' | 'audit' | 'testing';

export const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useSession();
  const isOwner = user?.role === 'owner';

  const [activeSection, setActiveSection] = useState<SectionKey>('account');

  return (
    <div className={styles.wrapper}>
      <header className={styles.header}>
        <button className={styles.backBtn} onClick={() => navigate('/dashboard')}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="15 18 9 12 15 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Kembali ke Dashboard
        </button>
        <h1 className={styles.title}>Pengaturan Sistem</h1>
      </header>

      <div className={styles.layout}>
        {/* Navigation Sidebar / Tabs */}
        <nav className={styles.nav}>
          <button
            className={`${styles.navItem} ${activeSection === 'account' ? styles.navActive : ''}`}
            onClick={() => setActiveSection('account')}
          >
            Akun & Keamanan
          </button>
          <button
            className={`${styles.navItem} ${activeSection === 'notifications' ? styles.navActive : ''}`}
            onClick={() => setActiveSection('notifications')}
          >
            Notifikasi Pribadi
          </button>
          <button
            className={`${styles.navItem} ${activeSection === 'reports' ? styles.navActive : ''}`}
            onClick={() => setActiveSection('reports')}
          >
            Laporan & Rekap Suhu
          </button>

          {isOwner && (
            <>
              <div className={styles.navGroupTitle}>KHUSUS OWNER</div>
              <button
                className={`${styles.navItem} ${activeSection === 'users' ? styles.navActive : ''}`}
                onClick={() => setActiveSection('users')}
              >
                Kelola Pengguna
              </button>
              <button
                className={`${styles.navItem} ${activeSection === 'devices' ? styles.navActive : ''}`}
                onClick={() => setActiveSection('devices')}
              >
                Kelola Perangkat IoT
              </button>
              <button
                className={`${styles.navItem} ${activeSection === 'audit' ? styles.navActive : ''}`}
                onClick={() => setActiveSection('audit')}
              >
                Log Aktivitas & Audit
              </button>
              <button
                className={`${styles.navItem} ${activeSection === 'testing' ? styles.navActive : ''}`}
                onClick={() => setActiveSection('testing')}
              >
                Mode Testing
              </button>
            </>
          )}
        </nav>

        {/* Content Panel */}
        <main className={styles.content}>
          {activeSection === 'account' && <AccountSection />}
          {activeSection === 'notifications' && <NotificationSection />}
          {activeSection === 'reports' && <ReportSection />}
          {activeSection === 'users' && isOwner && <UsersSection />}
          {activeSection === 'devices' && isOwner && <DevicesSection />}
          {activeSection === 'audit' && isOwner && <AuditLogSection />}
          {activeSection === 'testing' && isOwner && <TestingSection />}
        </main>
      </div>
    </div>
  );
};
