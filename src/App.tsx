import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { LoginPage } from './features/auth/LoginPage';
import { InvitePage } from './features/auth/InvitePage';
import { RequireRole } from './features/auth/RequireRole';
import { Dashboard } from './features/dashboard/Dashboard';
import { NotFoundPage } from './components/NotFoundPage';
import { NotifProvider } from './features/dashboard/notifications/NotifProvider';

export const App: React.FC = () => {
  // Theme initialization
  useEffect(() => {
    const savedTheme = localStorage.getItem('aa_theme');
    if (savedTheme) {
      document.documentElement.setAttribute('data-theme', savedTheme);
    }
  }, []);

  return (
    <BrowserRouter>
      <NotifProvider>
        <Routes>
          {/* Halaman Login (pertama kali dibuka) */}
          <Route path="/" element={<LoginPage />} />

          {/* Undangan Pendaftaran Sekali Pakai */}
          <Route path="/undangan/:token" element={<InvitePage />} />

          {/* Dashboard Monitoring & Kontrol */}
          <Route
            path="/dashboard"
            element={
              <RequireRole>
                <Dashboard />
              </RequireRole>
            }
          />

          {/* Pengaturan & Laporan diarahkan ke Master Dashboard dengan tab yang sesuai */}
          <Route
            path="/pengaturan"
            element={
              <RequireRole>
                <Navigate to="/dashboard?tab=account" replace />
              </RequireRole>
            }
          />

          {/* 404 Biasa */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </NotifProvider>
    </BrowserRouter>
  );
};

export default App;
