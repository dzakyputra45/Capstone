import React, { useState } from 'react';
import styles from './BlowerCard.module.css';

interface ThresholdInputProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
}

/** Ambang suhu: bisa diketik langsung (koma atau titik) atau diubah 1° dengan tombol. */
export const ThresholdInput: React.FC<ThresholdInputProps> = ({ label, value, onChange }) => {
  // Teks mentah hanya dipakai selama mengetik, supaya "28," atau "-" tidak langsung dibuang
  const [typing, setTyping] = useState<string | null>(null);

  const handleType = (text: string) => {
    setTyping(text);
    const normalized = text.trim().replace(',', '.');
    if (/^-?\d+(\.\d*)?$/.test(normalized)) onChange(Number(normalized));
  };

  return (
    <div className={styles.stepperBox}>
      <span className={styles.stepperLabel}>{label}</span>
      <div className={styles.stepperCtrl}>
        <button type="button" className={styles.stepBtn} onClick={() => onChange(value - 1)} aria-label={`Kurangi ${label}`}>
          -
        </button>
        <span className={styles.stepVal}>
          <input
            type="text"
            inputMode="decimal"
            className={styles.stepInput}
            aria-label={`${label} dalam derajat Celsius`}
            value={typing ?? String(value).replace('.', ',')}
            onChange={(e) => handleType(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={() => setTyping(null)}
            maxLength={6}
          />
          °C
        </span>
        <button type="button" className={styles.stepBtn} onClick={() => onChange(value + 1)} aria-label={`Tambah ${label}`}>
          +
        </button>
      </div>
    </div>
  );
};
