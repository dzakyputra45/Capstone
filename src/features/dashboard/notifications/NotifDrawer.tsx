import React, { useState } from 'react';
import { useDashboardStore } from '../state/reducer';
import { useSession } from '../../auth/useSession';
import { authFetch } from '../../../lib/api';
import styles from './NotifDrawer.module.css';
import { ROLE } from '../../../lib/schemas';

export const NotifDrawer: React.FC = () => {
  const { user } = useSession();
  const isOwner = user?.role === ROLE.OWNER;
  const isOpen = useDashboardStore((s) => s.notifDrawerOpen);
  const setOpen = useDashboardStore((s) => s.setNotifDrawerOpen);
  const notifications = useDashboardStore((s) => s.notifications);
  const markAllRead = useDashboardStore((s) => s.markAllNotificationsRead);
  const addNotification = useDashboardStore((s) => s.addNotification);

  const notifPreferences = useDashboardStore((s) => s.notifPreferences);
  const updatePreference = useDashboardStore((s) => s.updateNotifPreference);

  const [activeTab, setActiveTab] = useState<'riwayat' | 'pengaturan'>('riwayat');

  if (!isOpen) return null;

  const handleClose = () => {
    markAllRead();
    setOpen(false);
  };

  const sendTestNotification = () => {
    addNotification({
      type: 'system',
      title: 'Notifikasi Uji',
      message: 'Ini adalah pesan uji sistem notifikasi Anggrek Astuti.',
    });
  };

  const getDotClass = (type: string) => {
    switch (type) {
      case 'fan':
        return styles.dotGold;
      case 'temp':
        return styles.dotHot;
      case 'esp':
      case 'sensor':
        return styles.dotRed;
      default:
        return styles.dotOk;
    }
  };

  return (
    <div className={styles.overlay} onClick={handleClose}>
      <div
        className={`${styles.drawer} animDrawerSlideIn`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.drawerHeader}>
          <div className={styles.headerTitle}>Notifikasi</div>
          <button className={styles.closeBtn} onClick={handleClose} aria-label="Tutup drawer">
            ×
          </button>
        </div>

        {/* Tab switcher */}
        <div className={styles.tabGroup}>
          <button
            className={`${styles.tabBtn} ${activeTab === 'riwayat' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('riwayat')}
          >
            Riwayat
          </button>
          <button
            className={`${styles.tabBtn} ${activeTab === 'pengaturan' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('pengaturan')}
          >
            Pengaturan
          </button>
        </div>

        {/* Content */}
        <div className={styles.drawerBody}>
          {activeTab === 'riwayat' ? (
            <div className={styles.list}>
              {notifications.length === 0 ? (
                <div className={styles.empty}>Belum ada riwayat notifikasi.</div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className={`${styles.item} ${!n.read ? styles.unreadItem : ''}`}>
                    <span className={`${styles.itemDot} ${getDotClass(n.type)}`} />
                    <div className={styles.itemContent}>
                      <div className={styles.itemTop}>
                        <span className={styles.itemTitle}>{n.title}</span>
                        <span className={styles.itemTime}>{n.timestamp}</span>
                      </div>
                      <p className={styles.itemMsg}>{n.message}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className={styles.settingsPanel}>
              <div className={styles.settingsGroup}>
                <div className={styles.prefRow}>
                  <div>
                    <div className={styles.prefTitle}>Blower menyala</div>
                    <div className={styles.prefSub}>Saat blower berpindah status ke aktif</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifPreferences.fanOn}
                    onChange={(e) => updatePreference('fanOn', e.target.checked)}
                    className={styles.switchBox}
                  />
                </div>

                <div className={styles.prefRow}>
                  <div>
                    <div className={styles.prefTitle}>Sensor mati</div>
                    <div className={styles.prefSub}>Saat sensor suhu/kelembapan terputus</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifPreferences.sensorOff}
                    onChange={(e) => updatePreference('sensorOff', e.target.checked)}
                    className={styles.switchBox}
                  />
                </div>

                <div className={styles.prefRow}>
                  <div>
                    <div className={styles.prefTitle}>Suhu di atas batas</div>
                    <div className={styles.prefSub}>Saat suhu melewati ambang atas peringatan</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifPreferences.tempHigh}
                    onChange={(e) => updatePreference('tempHigh', e.target.checked)}
                    className={styles.switchBox}
                  />
                </div>

                <div className={styles.prefRow}>
                  <div>
                    <div className={styles.prefTitle}>Alat utama terputus</div>
                    <div className={styles.prefSub}>Saat ESP32 tidak mengirim denyut status</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifPreferences.espOffline}
                    onChange={(e) => updatePreference('espOffline', e.target.checked)}
                    className={styles.switchBox}
                  />
                </div>

                {isOwner && (
                  <div className={styles.prefRow}>
                    <div>
                      <div className={styles.prefTitle}>Koneksi Telegram</div>
                      <div className={styles.prefSub}>Kirim tembusan notifikasi ke bot Telegram</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifPreferences.telegram}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        updatePreference('telegram', checked);
                        authFetch('/telegram', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ enabled: checked }),
                        }).catch(() => {});
                      }}
                      className={styles.switchBox}
                    />
                  </div>
                )}
              </div>

              <button className={styles.testBtn} onClick={sendTestNotification}>
                Kirim notifikasi uji
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
