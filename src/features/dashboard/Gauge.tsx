import React, { useEffect, useState, useRef } from 'react';
import { getGaugeColor, getTempTag, getHumidityTag } from './state/rules';
import styles from './Gauge.module.css';

interface GaugeProps {
  type: 'suhu' | 'kelembapan';
  value: number | null;
  upperThreshold: number;
}

export const Gauge: React.FC<GaugeProps> = ({ type, value, upperThreshold }) => {
  const isTemp = type === 'suhu';
  const min = isTemp ? 10 : 20;
  const max = isTemp ? 40 : 100;

  // Fraction for arc length (0 to 1)
  const fraction = value !== null ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
  const arcLength = fraction * 75;

  // Ideal band calculation
  // Temp ideal: 20-30 -> f1 = (20-10)/30 = 0.3333, f2 = (30-10)/30 = 0.6667
  // Humidity ideal: 50-80 -> f1 = (50-20)/80 = 0.375, f2 = (80-20)/80 = 0.75
  const idealF1 = isTemp ? (20 - 10) / 30 : (50 - 20) / 80;
  const idealF2 = isTemp ? (30 - 10) / 30 : (80 - 20) / 80;
  const idealStart = idealF1 * 75;
  const idealLength = (idealF2 - idealF1) * 75;

  const strokeColor = getGaugeColor(type, value, upperThreshold);
  const tagInfo = isTemp ? getTempTag(value, upperThreshold) : getHumidityTag(value);

  // Count-up animation using requestAnimationFrame (800ms easeOutCubic)
  const [displayValue, setDisplayValue] = useState<number>(0);
  const prevValueRef = useRef<number>(0);

  useEffect(() => {
    if (value === null) return;

    const startVal = prevValueRef.current;
    const targetVal = value;
    const startTime = performance.now();
    const duration = 800; // 800ms easeOutCubic

    let frameId: number;

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(1, elapsed / duration);
      // easeOutCubic: 1 - (1 - p)^3
      const ease = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (targetVal - startVal) * ease;

      setDisplayValue(current);

      if (progress < 1) {
        frameId = requestAnimationFrame(animate);
      } else {
        prevValueRef.current = targetVal;
      }
    };

    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, [value]);

  const formattedValue =
    value === null
      ? '--'
      : isTemp
      ? displayValue.toFixed(1)
      : Math.round(displayValue).toString();

  const unit = isTemp ? '°C' : '%';

  return (
    <div className={styles.gaugeContainer}>
      <div className={styles.svgWrap}>
        <svg viewBox="0 0 120 120" className={styles.svg}>
          {/* Rotate 135 deg to make 270 deg arc centered with opening at bottom */}
          <g transform="rotate(135 60 60)">
            {/* Background Track */}
            <circle
              cx="60"
              cy="60"
              r="50"
              fill="none"
              stroke="#2e2920"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray="75 100"
              pathLength="100"
            />

            {/* Ideal Range Band */}
            <circle
              cx="60"
              cy="60"
              r="50"
              fill="none"
              stroke="rgba(232, 207, 148, 0.28)"
              strokeWidth="13"
              strokeLinecap="butt"
              strokeDasharray={`${idealLength} ${100 - idealLength}`}
              strokeDashoffset={-idealStart}
              pathLength="100"
            />

            {/* Value Arc */}
            <circle
              cx="60"
              cy="60"
              r="50"
              fill="none"
              stroke={strokeColor}
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={`${arcLength} 100`}
              pathLength="100"
              className="gaugeArcTransition"
            />
          </g>
        </svg>

        {/* Center reading */}
        <div className={styles.centerText}>
          <div className={styles.numberRow}>
            <span className={styles.bigNumber}>{formattedValue}</span>
            {value !== null && <span className={styles.unit}>{unit}</span>}
          </div>
          <span className={styles.label}>{isTemp ? 'SUHU' : 'KELEMBAPAN'}</span>
        </div>
      </div>

      <div className={styles.tagWrap}>
        <span className={styles.tag} style={{ borderColor: tagInfo.color, color: tagInfo.color }}>
          {tagInfo.label}
        </span>
      </div>
    </div>
  );
};
