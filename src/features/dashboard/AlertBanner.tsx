import React from 'react';
import { useDashboardStore } from './state/reducer';
import { getAlertBanner } from './state/rules';
import styles from './AlertBanner.module.css';

export const AlertBanner: React.FC = () => {
  const temperature = useDashboardStore((s) => s.temperature);
  const humidity = useDashboardStore((s) => s.humidity);
  const sensorOk = useDashboardStore((s) => s.sensorOk);
  const fanOn = useDashboardStore((s) => s.fanOn);
  const espOnline = useDashboardStore((s) => s.espOnline);
  const upperThreshold = useDashboardStore((s) => s.upperThreshold);
  const lowerThreshold = useDashboardStore((s) => s.lowerThreshold);

  const alert = getAlertBanner({
    temperature,
    humidity,
    sensorOk,
    fanOn,
    espOnline,
    upperThreshold,
    lowerThreshold,
  });

  if (!alert) return null;

  return (
    <div
      className={`${styles.banner} ${alert.type === 'bad' ? styles.bad : styles.hot} animBannerSlideDown`}
      role="alert"
    >
      <div className={styles.iconWrap}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="12" y1="9" x2="12" y2="13" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="12" y1="17" x2="12.01" y2="17" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <div className={styles.text}>{alert.message}</div>
    </div>
  );
};
