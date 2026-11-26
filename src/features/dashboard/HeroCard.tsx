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

  // Kalkulasi VPD (Vapor Pressure Deficit) dalam kPa untuk tanaman anggrek
  let vpd: number | null = null;
  let vpdStatus: 'ideal' | 'cepat' | 'lambat' = 'ideal';
  let vpdTip = '';

  if (temperature !== null && humidity !== null) {
    const vpSat = 0.61078 * Math.exp((17.27 * temperature) / (temperature + 237.3));
    const vpAct = vpSat * (humidity / 100);
    vpd = Math.round((vpSat - vpAct) * 100) / 100;

    if (vpd >= 0.8 && vpd <= 1.25) {
      vpdStatus = 'ideal';
      vpdTip = 'Laju penguapan ideal. Stomata anggrek terbuka optimal menyerap nutrisi.';
    } else if (vpd > 1.25) {
      vpdStatus = 'cepat';
      vpdTip = 'Penguapan cepat (udara kering). Disarankan misting/pengabutan tambahan.';
    } else {
      vpdStatus = 'lambat';
      vpdTip = 'Penguapan lambat (udara basah). Jaga sirkulasi blower agar daun cepat kering.';
    }
  }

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

        {/* Indikator Iklim Agronomi Anggrek (VPD) */}
        {vpd !== null && (
          <div className={styles.vpdRow}>
            <span
              className={`${styles.vpdBadge} ${
                vpdStatus === 'ideal'
                  ? styles.vpdIdeal
                  : vpdStatus === 'cepat'
                  ? styles.vpdCepat
                  : styles.vpdLambat
              }`}
            >
              VPD {vpd.toFixed(2)} kPa • {vpdStatus === 'ideal' ? 'Penguapan Ideal' : vpdStatus === 'cepat' ? 'Penguapan Cepat' : 'Penguapan Lambat'}
            </span>
            <span className={styles.orchidTip}>💡 {vpdTip}</span>
          </div>
        )}
      </div>

      <div className={styles.gaugesRow}>
        <Gauge type="suhu" value={temperature} upperThreshold={upperThreshold} />
        <Gauge type="kelembapan" value={humidity} upperThreshold={upperThreshold} />
      </div>
    </div>
  );
};
