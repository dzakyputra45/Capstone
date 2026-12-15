import React from 'react';
import styles from './GuestPage.module.css';

// [x, y, skala, jeda mekar, fase gerak]
const BLOOMS: [number, number, number, number, number][] = [
  [292, 330, 1.12, 0.1, 0],
  [318, 196, 1.02, 0.5, -1.4],
  [430, 140, 0.88, 0.9, -2.6],
  [492, 226, 0.66, 1.3, -3.5],
  [196, 278, 0.62, 1.1, -0.8],
];

const FALLING_PETALS: [number, number, number, number][] = [
  [430, 190, 9, 0],
  [320, 260, 11, 3],
  [500, 250, 10, 6],
];

const WINDS = [
  'M10 210C90 180 150 240 240 210',
  'M0 330C70 320 120 360 220 335',
  'M30 470C100 440 160 500 250 470',
];

const WING = 'M0 0C-26 -30 -48 -14 -34 4C-48 22 -18 32 0 6Z';

export const OrchidScene: React.FC = () => (
  <svg viewBox="-10 0 660 760" role="img" aria-label="Ilustrasi anggrek di dalam pot">
    <defs>
      <radialGradient id="guestPetal" cx="50%" cy="100%" r="100%">
        <stop offset="0" stopColor="#e0209a" />
        <stop offset=".45" stopColor="#ff86d0" />
        <stop offset="1" stopColor="#ffe6f6" />
      </radialGradient>
      <radialGradient id="guestWing" cx="50%" cy="50%" r="60%">
        <stop offset=".65" stopColor="#ffcf3f" />
        <stop offset="1" stopColor="#ff7a1a" />
      </radialGradient>
      <linearGradient id="guestLeaf" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#5ee08a" />
        <stop offset="1" stopColor="#12764a" />
      </linearGradient>
      <g id="guestPetalSide">
        <path d="M0 0C-20 -26 -74 -44 -80 -8C-84 26 -34 34 0 0Z" fill="url(#guestPetal)" />
        <path
          d="M0 0Q-34 -14 -62 -14M0 0Q-34 -2 -64 2M0 0Q-28 10 -52 16"
          stroke="#c4148a"
          strokeWidth="1.4"
          fill="none"
          opacity=".55"
        />
      </g>
      <g id="guestSepal">
        <path d="M0 0C-30 -20 -30 -66 0 -82C30 -66 30 -20 0 0Z" fill="url(#guestPetal)" />
        <path
          d="M0 0Q-8 -36 0 -68M0 0Q-16 -30 -12 -56M0 0Q16 -30 12 -56"
          stroke="#c4148a"
          strokeWidth="1.3"
          fill="none"
          opacity=".5"
        />
      </g>
      <g id="guestOrchid">
        <use href="#guestSepal" />
        <use href="#guestSepal" transform="rotate(138) scale(.88)" />
        <use href="#guestSepal" transform="rotate(-138) scale(.88)" />
        <use href="#guestPetalSide" />
        <use href="#guestPetalSide" transform="scale(-1 1)" />
        <path d="M0 4C-14 8 -34 22 -22 38C-14 46 -6 34 0 30C6 34 14 46 22 38C34 22 14 8 0 4Z" fill="#c2127f" />
        <path
          d="M-6 34Q-14 52 -24 50M6 34Q14 52 24 50"
          stroke="#ffd23f"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
        <circle cy="10" r="10" fill="#ffd23f" />
        <circle cx="-4" cy="14" r="2" fill="#c2127f" />
        <circle cx="4" cy="13" r="2" fill="#c2127f" />
        <path d="M-5 -2a6 8 0 0 1 10 0l-5 9z" fill="#fff" />
      </g>
    </defs>

    <g className={styles.plant}>
      <g className={styles.leaf} fill="url(#guestLeaf)">
        <path d="M300 648C250 560 120 556 70 628C150 690 250 696 300 648Z" />
        <path d="M300 648C360 556 486 566 534 624C456 694 350 694 300 648Z" />
        <path d="M298 652C262 600 186 626 170 684C228 700 280 686 298 652Z" opacity=".9" />
      </g>
      <g className={styles.stem}>
        <g className={styles.sway}>
          <g fill="none" stroke="#4fae5c" strokeLinecap="round">
            <path d="M300 642C290 470 270 300 330 196C378 116 456 118 486 196" strokeWidth="10" />
            <path d="M286 420C236 382 210 342 204 298" strokeWidth="7" />
          </g>
          {BLOOMS.map(([x, y, scale, open, phase]) => (
            <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${scale})`}>
              <g className={styles.opening} style={{ animationDelay: `${open}s` }}>
                <g className={styles.bloom} style={{ animationDelay: `${phase}s` }}>
                  <use href="#guestOrchid" />
                </g>
              </g>
            </g>
          ))}
          <ellipse cx="503" cy="288" rx="11" ry="15" fill="#ff86d0" />
        </g>
      </g>
      <path d="M222 646H378L356 740H244Z" fill="#e06a3b" />
      <rect x="210" y="632" width="180" height="28" rx="10" fill="#ff8a55" />
    </g>

    <g>
      {WINDS.map((d, i) => (
        <path key={d} className={styles.wind} d={d} style={{ animationDelay: `${i * -0.28}s` }} />
      ))}
    </g>

    <g fill="#ff86d0">
      {FALLING_PETALS.map(([x, y, duration, delay]) => (
        <path
          key={x}
          className={styles.petal}
          style={{ animationDuration: `${duration}s`, animationDelay: `${delay}s` }}
          d={`M${x} ${y}q18 -6 16 14q-14 10 -16 -14z`}
        />
      ))}
    </g>

    <g className={styles.butterfly}>
      <path className={`${styles.wing} ${styles.wingLeft}`} d={WING} fill="url(#guestWing)" />
      <g transform="scale(-1 1)">
        <path className={`${styles.wing} ${styles.wingLeft}`} d={WING} fill="url(#guestWing)" />
      </g>
      <rect x="-2.5" y="-10" width="5" height="26" rx="2.5" fill="#3b2410" />
    </g>
  </svg>
);
