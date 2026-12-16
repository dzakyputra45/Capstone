import React, { useState } from 'react';
import { MIN_PASSWORD_LEN, MAX_PASSWORD_LEN } from '../../lib/api';
import styles from './LoginPage.module.css';

interface PasswordInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password' | 'off';
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  required?: boolean;
}

/** Kolom sandi dengan tombol mata untuk menampilkan atau menyembunyikan isinya. */
export const PasswordInput: React.FC<PasswordInputProps> = ({
  id,
  value,
  onChange,
  autoComplete,
  placeholder = `${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter`,
  minLength = MIN_PASSWORD_LEN,
  maxLength = MAX_PASSWORD_LEN,
  required = true,
}) => {
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.passwordWrap}>
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        className={styles.input}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        minLength={minLength}
        maxLength={maxLength}
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
        required={required}
      />
      <button
        type="button"
        className={styles.eyeBtn}
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
        title={visible ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {visible && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  );
};
