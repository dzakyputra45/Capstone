import React from 'react';
import { useNavigate } from 'react-router-dom';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        textAlign: 'center',
      }}
    >
      <div
        style={{
          background: 'var(--card)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-card)',
          padding: '40px 32px',
          maxWidth: 420,
          width: '100%',
        }}
      >
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 48, fontWeight: 700, color: 'var(--gt)', marginBottom: 8 }}>
          404
        </div>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22, marginBottom: 8, color: 'var(--ink)' }}>
          Halaman Tidak Ditemukan
        </h2>
        <p style={{ fontSize: 13.5, color: 'var(--mute)', marginBottom: 24 }}>
          Tautan yang Anda tuju tidak tersedia atau Anda tidak memiliki akses ke halaman ini.
        </p>
        <button
          onClick={() => navigate('/')}
          style={{
            padding: '10px 24px',
            borderRadius: 'var(--radius-pill)',
            background: 'var(--gold)',
            color: '#17130f',
            fontWeight: 700,
            fontSize: 13.5,
          }}
        >
          Kembali ke Beranda
        </button>
      </div>
    </div>
  );
};
