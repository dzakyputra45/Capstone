import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { LoginPage } from './features/auth/LoginPage';
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage';
import { InvitePage } from './features/auth/InvitePage';
import { RequireRole } from './features/auth/RequireRole';
import { Dashboard } from './features/dashboard/Dashboard';
import { GuestPage } from './features/guest/GuestPage';
import { NotFoundPage } from './components/NotFoundPage';
import { NotifProvider } from './features/dashboard/notifications/NotifProvider';
import { BASE_PATH } from './lib/config';

export const App: React.FC = () => {
  // Theme initialization
  useEffect(() => {
    const savedTheme = localStorage.getItem('aa_theme');
    if (savedTheme) {
      document.documentElement.setAttribute('data-theme', savedTheme);
    }
  }, []);

  return (
    <BrowserRouter basename={BASE_PATH}>
      <Routes>
        {/* Layar tamu tanpa login; di luar NotifProvider agar notifikasi tidak muncul di LCD */}
        <Route path="/tamu" element={<GuestPage />} />

        <Route
          element={
            <NotifProvider>
              <Outlet />
            </NotifProvider>
          }
        >
          {/* Halaman Login (pertama kali dibuka) */}
          <Route path="/" element={<LoginPage />} />

          {/* Lupa sandi: ubah sandi di laptop server, atau petunjuk di perangkat lain */}
          <Route path="/lupa-sandi" element={<ForgotPasswordPage />} />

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
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default App;
