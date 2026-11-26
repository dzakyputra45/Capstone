import React from 'react';
import { useDashboardStore } from './state/reducer';
import { getSensorColor } from './state/rules';
import styles from './PlanCard.module.css';

const BEDS = [26, 56, 138, 168] as const;
const CIRCLES_PER_BED = 8;

const BLOWERS: [number, number][] = [
  [28, 70],
  [28, 146],
  [292, 70],
  [292, 146],
];

const BLADE_ANGLES = [0, 120, 240];

export const PlanCard: React.FC = () => {
  const espOnline = useDashboardStore((s) => s.espOnline);
  const fanOn = useDashboardStore((s) => s.fanOn);
  const sensorOk = useDashboardStore((s) => s.sensorOk);
  const temperature = useDashboardStore((s) => s.temperature);
  const humidity = useDashboardStore((s) => s.humidity);
  const upperThreshold = useDashboardStore((s) => s.upperThreshold);
  const lowerThreshold = useDashboardStore((s) => s.lowerThreshold);

  const sensorColor = getSensorColor({
    temperature,
    humidity,
    sensorOk,
    fanOn,
    espOnline,
    upperThreshold,
    lowerThreshold,
  });

  const showWind = espOnline && fanOn;
  const isSensorActive = espOnline && sensorOk && temperature !== null;

  return (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.cardTitle}>DENAH GREENHOUSE</div>
      </div>

      {/* SVG Denah */}
      <div className={styles.svgContainer}>
        <svg
          viewBox="-26 0 346 210"
          xmlns="http://www.w3.org/2000/svg"
          className={styles.svg}
        >
          {/* Walls */}
          <rect
            x={4}
            y={4}
            width={312}
            height={202}
            rx={18}
            fill="var(--soft)"
            stroke="var(--line)"
            strokeWidth={2}
          />

          {/* 4 Plant Beds */}
          {BEDS.map((by) => (
            <g key={`bed-${by}`}>
              <rect
                x={52}
                y={by}
                width={220}
                height={22}
                rx={8}
                fill="var(--card)"
                stroke="var(--line)"
                strokeWidth={1}
              />
              {Array.from({ length: CIRCLES_PER_BED }, (_, i) => (
                <circle
                  key={`dot-${by}-${i}`}
                  cx={66 + i * 28}
                  cy={by + 11}
                  r={5}
                  fill="var(--gt)"
                  opacity={0.5}
                />
              ))}
            </g>
          ))}

          {/* 4 Blowers */}
          {BLOWERS.map(([x, y]) => (
            <g key={`blower-${x}-${y}`}>
              {/* Housing */}
              <circle
                cx={x}
                cy={y}
                r={13}
                fill="var(--card)"
                stroke="var(--ink)"
                strokeWidth={2}
              />
              {/* Blades */}
              <g
                className={fanOn ? styles.bladesSpin : undefined}
                style={{
                  transformOrigin: `${x}px ${y}px`,
                  transformBox: 'view-box',
                }}
              >
                {BLADE_ANGLES.map((angle) => (
                  <ellipse
                    key={`blade-${x}-${y}-${angle}`}
                    cx={x}
                    cy={y - 7}
                    rx={3.5}
                    ry={6}
                    fill="var(--ink)"
                    transform={`rotate(${angle} ${x} ${y})`}
                  />
                ))}
              </g>
            </g>
          ))}

          {/* Wind Flow Animation */}
          {showWind &&
            [70, 146].map((blowerY) =>
              [-5, 5].map((offset) => (
                <g key={`wind-${blowerY}-${offset}`}>
                  {/* Front blower wind line */}
                  <line
                    x1={13}
                    y1={blowerY + offset}
                    x2={-14}
                    y2={blowerY + offset}
                    stroke="var(--gt)"
                    strokeWidth={2}
                    opacity={0.5}
                    strokeLinecap="round"
                    strokeDasharray="6 9"
                    className={styles.windLine}
                  />
                  {/* Back blower wind line */}
                  <line
                    x1={277}
                    y1={blowerY + offset}
                    x2={56}
                    y2={blowerY + offset}
                    stroke="var(--gt)"
                    strokeWidth={2}
                    opacity={0.5}
                    strokeLinecap="round"
                    strokeDasharray="6 9"
                    className={styles.windLine}
                  />
                  {/* Front Arrowhead */}
                  <polygon
                    points={`-14,${blowerY + offset - 4} -22,${blowerY + offset} -14,${blowerY + offset + 4}`}
                    fill="var(--gt)"
                    opacity={0.85}
                  />
                  {/* Back Arrowhead */}
                  <polygon
                    points={`56,${blowerY + offset - 4} 48,${blowerY + offset} 56,${blowerY + offset + 4}`}
                    fill="var(--gt)"
                    opacity={0.85}
                  />
                </g>
              ))
            )}

          {/* Blower Labels */}
          <text x={28} y={172} className={styles.blowerLabel}>
            Depan
          </text>
          <text x={292} y={172} className={styles.blowerLabel}>
            Belakang
          </text>

          {/* Center Sensor */}
          <g>
            {/* Pulsing halo */}
            {isSensorActive && (
              <circle
                cx={160}
                cy={108}
                r={14}
                fill={sensorColor}
                opacity={0.4}
                className={styles.sensorHalo}
                style={{
                  transformBox: 'fill-box',
                  transformOrigin: 'center',
                }}
              />
            )}
            {/* Core dot */}
            <circle cx={160} cy={108} r={7} fill={sensorColor} />

            {/* Reading value on map */}
            <text x={160} y={92} className={styles.sensorValueText}>
              {isSensorActive ? `${temperature.toFixed(1)}°` : '--'}
            </text>
            <text x={160} y={134} className={styles.sensorStatusText}>
              {isSensorActive ? 'Sensor' : 'Belum Terbaca'}
            </text>
          </g>
        </svg>
      </div>

      {/* Info Row below Map */}
      <div className={styles.infoRow}>
        <div className={styles.infoMeta}>
          <div className={styles.infoTitle}>Sensor suhu dan kelembapan</div>
          <div className={styles.infoSub}>Di tengah greenhouse</div>
        </div>

        <div className={styles.infoRight}>
          <span className={`${styles.statusChip} ${isSensorActive ? styles.chipOk : styles.chipMute}`}>
            {isSensorActive ? 'Aktif' : 'Nonaktif'}
          </span>
          <div className={styles.readingValues}>
            <span className={styles.tempVal}>{temperature !== null ? `${temperature.toFixed(1)}°C` : '--'}</span>
            <span className={styles.humidVal}>{humidity !== null ? `${humidity}%` : '--'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
