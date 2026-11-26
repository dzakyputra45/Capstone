import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useDashboardStore } from '../state/reducer';
import { Toast, type ToastData } from './Toast';

interface NotifContextType {
  showToast: (title: string, message: string) => void;
}

const NotifContext = createContext<NotifContextType | null>(null);

export const useNotifications = () => {
  const ctx = useContext(NotifContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within NotifProvider');
  }
  return ctx;
};

export const NotifProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastData[]>([]);

  const fanOn = useDashboardStore((s) => s.fanOn);
  const espOnline = useDashboardStore((s) => s.espOnline);
  const sensorOk = useDashboardStore((s) => s.sensorOk);
  const temperature = useDashboardStore((s) => s.temperature);
  const upperThreshold = useDashboardStore((s) => s.upperThreshold);
  const mode = useDashboardStore((s) => s.mode);

  const prevRef = useRef({
    fanOn,
    espOnline,
    sensorOk,
    tempAlertTriggered: false,
  });

  const showToast = (title: string, message: string) => {
    const newToast: ToastData = {
      id: 'toast-' + Date.now() + '-' + Math.random().toString(36).substring(2, 5),
      title,
      message,
    };
    setToasts((prev) => [newToast, ...prev.slice(0, 3)]);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Rule 1: Blower 0 -> 1
  useEffect(() => {
    if (!prevRef.current.fanOn && fanOn) {
      let desc = 'Blower dinyalakan';
      if (mode === 'auto') {
        desc = `Blower otomatis menyala (Suhu ${temperature ? temperature.toFixed(1) : ''}°C)`;
      } else if (mode === 'timer') {
        desc = 'Blower menyala sesuai siklus timer';
      } else {
        desc = 'Blower dinyalakan manual';
      }
      showToast('Blower Menyala', desc);
    }
    prevRef.current.fanOn = fanOn;
  }, [fanOn, mode, temperature]);

  // Rule 2: ESP Online -> Offline
  useEffect(() => {
    if (prevRef.current.espOnline && !espOnline) {
      showToast('Alat Terputus', 'Alat utama (ESP32) terputus.');
    } else if (!prevRef.current.espOnline && espOnline) {
      showToast('Alat Kembali Online', 'Alat utama (ESP32) kembali terhubung.');
    }
    prevRef.current.espOnline = espOnline;
  }, [espOnline]);

  // Rule 3: Sensor Aktif -> Mati
  useEffect(() => {
    if (espOnline) {
      if (prevRef.current.sensorOk && !sensorOk) {
        showToast('Sensor Mati', 'Sensor tidak aktif, suhu tidak terbaca.');
      } else if (!prevRef.current.sensorOk && sensorOk) {
        showToast('Sensor Normal', 'Sensor suhu kembali aktif terbaca.');
      }
    }
    prevRef.current.sensorOk = sensorOk;
  }, [sensorOk, espOnline]);

  // Rule 4: Suhu melewati ambang atas dengan histeresis (reset saat t < atas - 1)
  useEffect(() => {
    if (temperature === null || !sensorOk || !espOnline) return;

    if (!prevRef.current.tempAlertTriggered && temperature >= upperThreshold) {
      prevRef.current.tempAlertTriggered = true;
      showToast('Peringatan Suhu Panas', `Suhu ${temperature.toFixed(1)}°C melewati ambang ${upperThreshold}°C.`);
    } else if (prevRef.current.tempAlertTriggered && temperature < upperThreshold - 1) {
      prevRef.current.tempAlertTriggered = false;
      showToast('Suhu Kembali Normal', `Suhu turun ke ${temperature.toFixed(1)}°C (di bawah batas peringatan).`);
    }
  }, [temperature, upperThreshold, sensorOk, espOnline]);

  return (
    <NotifContext.Provider value={{ showToast }}>
      {children}
      <Toast toasts={toasts} onDismiss={dismissToast} />
    </NotifContext.Provider>
  );
};
