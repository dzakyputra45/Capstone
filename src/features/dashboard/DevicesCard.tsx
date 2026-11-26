import React, { useState } from 'react';
import { useDashboardStore } from './state/reducer';
import { useSession } from '../auth/useSession';
import styles from './DevicesCard.module.css';

export const DevicesCard: React.FC = () => {
  const { user } = useSession();
  const canControl = user?.role === 'owner' || user?.role === 'operator';
  const espOnline = useDashboardStore((s) => s.espOnline);
  const sensorOk = useDashboardStore((s) => s.sensorOk);
  const temperature = useDashboardStore((s) => s.temperature);
  const fanOn = useDashboardStore((s) => s.fanOn);
  const mode = useDashboardStore((s) => s.mode);

  const toggleSensor = useDashboardStore((s) => s.toggleSensorSimulation);
  const toggleEsp = useDashboardStore((s) => s.toggleEspSimulation);
  const heatUp = useDashboardStore((s) => s.heatUpSimulation);

  const [simOpen, setSimOpen] = useState(false);

  const modeLabel =
    mode === 'auto' ? 'Mode otomatis' : mode === 'manual' ? 'Mode manual' : 'Mode timer';

  return (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.cardTitle}>STATUS PERANGKAT</div>
        {canControl && (
          <button className={styles.simToggleBtn} onClick={() => setSimOpen(!simOpen)}>
            {simOpen ? 'Tutup Kontrol Uji' : 'Panel Uji / Demo'}
          </button>
        )}
      </div>

      <div className={styles.deviceList}>
        {/* Alat Utama */}
        <div className={styles.deviceRow}>
          <div className={styles.deviceMeta}>
            <div className={styles.deviceName}>Alat utama</div>
            <div className={styles.deviceSub}>ESP32 di greenhouse</div>
          </div>
          <div>
            {espOnline ? (
              <span className={`${styles.chip} ${styles.chipGreen} animChipBlink`}>
                <span className={styles.dot} /> Terhubung
              </span>
            ) : (
              <span className={`${styles.chip} ${styles.chipRed}`}>Belum Terhubung</span>
            )}
          </div>
        </div>

        {/* Sensor */}
        <div className={styles.deviceRow}>
          <div className={styles.deviceMeta}>
            <div className={styles.deviceName}>Sensor suhu dan kelembapan</div>
            <div className={styles.deviceSub}>Di tengah greenhouse</div>
          </div>
          <div>
            {!espOnline ? (
              <span className={`${styles.chip} ${styles.chipGray}`}>Belum Terhubung</span>
            ) : sensorOk && temperature !== null ? (
              <span className={`${styles.chip} ${styles.chipGreen} animChipBlink`}>
                <span className={styles.dot} /> Aktif
              </span>
            ) : (
              <span className={`${styles.chip} ${styles.chipRed}`}>Tidak Terbaca</span>
            )}
          </div>
        </div>

        {/* Blower 4 Unit */}
        <div className={styles.deviceRow}>
          <div className={styles.deviceMeta}>
            <div className={styles.deviceName}>Blower, 4 unit</div>
            <div className={styles.deviceSub}>{modeLabel}</div>
          </div>
          <div>
            {!espOnline ? (
              <span className={`${styles.chip} ${styles.chipGray}`}>Belum Terhubung</span>
            ) : fanOn ? (
              <span className={`${styles.chip} ${styles.chipGold}`}>Menyala</span>
            ) : (
              <span className={`${styles.chip} ${styles.chipGray}`}>Mati</span>
            )}
          </div>
        </div>
      </div>

      {/* Simulator / Demo Section */}
      {simOpen && (
        <div className={`${styles.simPanel} animPanelFadeUp`}>
          <div className={styles.simHeading}>Kontrol Pengujian Simulasi (Demo):</div>
          <div className={styles.simButtons}>
            <button
              className={`${styles.simBtn} ${sensorOk ? styles.simActive : ''}`}
              onClick={toggleSensor}
            >
              Simulasi Sensor: {sensorOk ? 'Aktif' : 'Mati'}
            </button>
            <button
              className={`${styles.simBtn} ${espOnline ? styles.simActive : ''}`}
              onClick={toggleEsp}
            >
              Simulasi ESP32: {espOnline ? 'Online' : 'Offline'}
            </button>
            <button className={styles.simBtnHeat} onClick={heatUp}>
              Panaskan +3°C
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
