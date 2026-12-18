import React from 'react';
import { useDashboardStore } from './state/reducer';
import { getVerdict, getGlowColor } from './state/rules';
import { Gauge } from './Gauge';
import styles from './HeroCard.module.css';

export const HeroCard: React.FC = () => {
  const temperature = useDashboardStore((s) => s.temperature);
  const humidity = useDashboardStore((s) => s.humidity);
  const sensorOk = useDashboardStore((s) => s.sensorOk);
  const fanOn = useDashboardStore((s) => s.fanOn);
  const espOnline = useDashboardStore((s) => s.espOnline);
  const upperThreshold = useDashboardStore((s) => s.upperThreshold);
  const lowerThreshold = useDashboardStore((s) => s.lowerThreshold);

  const stateSummary = {
    temperature,
    humidity,
    sensorOk,
    fanOn,
    espOnline,
    upperThreshold,
    lowerThreshold,
  };

  const verdict = getVerdict(stateSummary);
  const glowColor = getGlowColor(stateSummary);

  const subText = !sensorOk || !espOnline || temperature === null
    ? 'Sensor belum terbaca / terputus'
    : 'Dari sensor di tengah greenhouse';

  return (
    <div
      className={`${styles.heroCard} heroGlowTransition`}
      style={{
        boxShadow: `0 0 0 1px ${glowColor}, 0 24px 60px -24px ${glowColor}`,
      }}
    >
      <div className={styles.left}>
        <div className={styles.categoryBadge}>KONDISI GREENHOUSE</div>
        <h2 className={styles.verdict}>{verdict}</h2>
        <p className={styles.subText}>{subText}</p>
      </div>

      <div className={styles.gaugesRow}>
        <Gauge type="suhu" value={temperature} upperThreshold={upperThreshold} />
        <Gauge type="kelembapan" value={humidity} upperThreshold={upperThreshold} />
      </div>
    </div>
  );
};
