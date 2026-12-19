import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useSession } from './useSession';
import type { Role } from '../../lib/schemas';

interface RequireRoleProps {
  children: React.ReactNode;
  allowedRoles?: Role[];
}

export const RequireRole: React.FC<RequireRoleProps> = ({ children, allowedRoles }) => {
  const { isLoggedIn, user } = useSession();

  if (!isLoggedIn || !user) {
    return <Navigate to="/" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div style={{ padding: '40px 20px', textAlign: 'center', maxWidth: 500, margin: '40px auto' }}>
        <h2 style={{ fontFamily: 'var(--font-display)', marginBottom: 12 }}>Akses Terbatas</h2>
        <p style={{ color: 'var(--mute)', marginBottom: 20 }}>
          Halaman ini hanya dapat diakses oleh peran: <strong>{allowedRoles.join(', ')}</strong>.
        </p>
        <Link
          to="/dashboard"
          style={{
            display: 'inline-block',
            padding: '10px 20px',
            borderRadius: 'var(--radius-pill)',
            backgroundColor: 'var(--gt)',
            color: '#fff',
            textDecoration: 'none',
            fontWeight: 600,
          }}
        >
          Kembali ke Dashboard
        </Link>
      </div>
    );
  }

  return <>{children}</>;
};
