import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTelemetry } from '../../hooks/useTelemetry';
import { useDashboardStore } from '../dashboard/state/reducer';
import { getHumidityTag, getTone, getVerdict } from '../dashboard/state/rules';
import { OrchidScene } from './OrchidScene';
import styles from './GuestPage.module.css';

const STORAGE_THEME = 'aa_tamu_tema';
// Server menandai alat offline setelah 25 detik; lewat dari ini berarti server sendiri tidak terjangkau
const STALE_SECONDS = 30;
const HIDE_CONTROLS_MS = 5000;

const formatDecimal = (value: number) => value.toFixed(1).replace('.', ',');

/** Jam dan umur data, dihitung dari saat data diterima agar tidak terpengaruh selisih jam perangkat. */
function useClock() {
  const receivedAt = useRef(0);
  const [clock, setClock] = useState(() => ({ now: new Date(), age: 0 }));

  useEffect(() => {
    receivedAt.current = Date.now();
    const tick = () =>
      setClock({ now: new Date(), age: Math.floor((Date.now() - receivedAt.current) / 1000) });
    const unsubscribe = useDashboardStore.subscribe((state, prev) => {
      if (state.lastDataTimestamp !== prev.lastDataTimestamp) {
        receivedAt.current = Date.now();
        tick();
      }
    });
    const timer = setInterval(tick, 1000);
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, []);

  return clock;
}

/** Tombol disembunyikan bila tidak ada yang menyentuh layar, supaya LCD tetap bersih. */
function useControlsVisible() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let timer = 0;
    const show = () => {
      setVisible(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => setVisible(false), HIDE_CONTROLS_MS);
    };
    show();
    const events = ['pointermove', 'pointerdown', 'keydown'];
    events.forEach((name) => window.addEventListener(name, show));
    return () => {
      clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, show));
    };
  }, []);

  return visible;
}

function toggleFullscreen() {
  const request = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
  request.catch(() => {});
}

export const GuestPage: React.FC = () => {
  useTelemetry();
  const { now, age } = useClock();
  const controlsVisible = useControlsVisible();
  const [dark, setDark] = useState(() => localStorage.getItem(STORAGE_THEME) === 'gelap');

  const store = useDashboardStore();
  const state = { ...store, espOnline: store.espOnline && age < STALE_SECONDS };
  const { temperature, humidity, fanOn, mode, espOnline, upperThreshold, lowerThreshold } = state;

  const tone = getTone(state);
  const hasReading = tone !== 'off' && temperature !== null && humidity !== null;
  const humidityTag = getHumidityTag(hasReading ? humidity : null);

  const blowerNote =
    mode === 'manual'
      ? 'Mode manual'
      : mode === 'timer'
        ? 'Mode timer'
        : fanOn
          ? `Mati di ${lowerThreshold} °C`
          : `Nyala di ${upperThreshold} °C`;

  const toggleTheme = () => {
    localStorage.setItem(STORAGE_THEME, dark ? 'terang' : 'gelap');
    setDark(!dark);
  };

  const pageClass = [
    styles.page,
    styles[tone],
    dark && styles.dark,
    espOnline && fanOn && styles.fanOn,
    hasReading && temperature >= upperThreshold && styles.wilted,
    !controlsVisible && styles.idle,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={pageClass}>
      <div className={styles.stage}>
        <OrchidScene />
      </div>

      <main className={styles.data}>
        <header className={styles.header}>
          <div>
            <h1>Anggrek Astuti Jogja</h1>
            <p>Greenhouse A</p>
          </div>
          <time className={styles.clock}>
            {now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
          </time>
        </header>

        <section className={styles.temperature}>
          <h2 className={styles.name}>Suhu</h2>
          <div className={styles.big}>
            {hasReading ? formatDecimal(temperature) : '--'}
            <small>°C</small>
          </div>
          <span className={styles.status}>{getVerdict(state)}</span>
        </section>

        <div className={styles.cards}>
          <section className={styles.card}>
            <h2 className={styles.name}>Kelembapan</h2>
            <div className={styles.mid}>
              {hasReading ? Math.round(humidity) : '--'}
              <small>%</small>
            </div>
            <div className={styles.sub}>{humidityTag.label}</div>
            <div className={styles.bar}>
              <i style={{ width: hasReading ? `${humidity}%` : 0 }} />
            </div>
          </section>

          <section className={styles.card}>
            <h2 className={styles.name}>Blower</h2>
            <div className={styles.fanRow}>
              <div className={styles.mid}>{!espOnline ? '--' : fanOn ? 'Nyala' : 'Mati'}</div>
              <svg viewBox="0 0 100 100" aria-hidden="true">
                <g className={styles.rotor}>
                  {[0, 120, 240].map((angle) => (
                    <path
                      key={angle}
                      d="M50 46C34 36 34 8 50 8s18 24 0 38Z"
                      transform={`rotate(${angle} 50 50)`}
                    />
                  ))}
                  <circle cx="50" cy="50" r="8" />
                </g>
              </svg>
            </div>
            <div className={styles.sub}>{espOnline ? blowerNote : 'Tanpa data'}</div>
          </section>
        </div>

        <footer className={styles.footer}>
          <span>
            <i className={styles.dot} />
            {espOnline ? `Diperbarui ${age} detik lalu` : 'Menunggu data dari alat'}
          </span>
          <span>Ideal: 20–30 °C · 50–80 %</span>
        </footer>
      </main>

      <nav className={styles.controls} aria-label="Pengaturan layar">
        <Link to="/">Halaman login</Link>
        {document.fullscreenEnabled && (
          <button type="button" onClick={toggleFullscreen}>
            Layar penuh
          </button>
        )}
        <button type="button" onClick={toggleTheme}>
          {dark ? 'Mode terang' : 'Mode gelap'}
        </button>
      </nav>
    </div>
  );
};
