import { create } from 'zustand';
import type { BlowerMode } from '../../../lib/schemas';
import { api, type ServerSettings } from '../../../lib/api';

export interface NotificationItem {
  id: string;
  type: 'fan' | 'sensor' | 'temp' | 'esp' | 'system';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
}

export interface ChartPoint {
  t: number;
  h: number;
  label: string;
}

export interface DashboardState {
  // Telemetri
  temperature: number | null;
  humidity: number | null;
  sensorOk: boolean;
  fanOn: boolean;
  mode: BlowerMode;
  espOnline: boolean;
  lastUpdateSecondsAgo: number;
  lastDataTimestamp: number;

  // Settings
  upperThreshold: number;
  lowerThreshold: number;
  draftUpper: number | null;
  draftLower: number | null;
  savedVersion: number;
  isSettingsDirty: boolean;
  settingsNotice: string | null;

  // Timer
  timerType: 'once' | 'cycle';
  timerOnHours: number;
  timerOffHours: number;
  timerSafety: boolean;
  timerRunning: boolean;
  timerPhase: 'nyala' | 'mati';
  timerRemainingSeconds: number;
  timerTotalSeconds: number;
  timerSpeedMultiplier: number;

  // Notifikasi
  notifications: NotificationItem[];
  notifDrawerOpen: boolean;
  notifPreferences: {
    fanOn: boolean;
    sensorOff: boolean;
    tempHigh: boolean;
    espOffline: boolean;
    telegram: boolean;
  };

  // UI State
  activeChartTab: 'suhu' | 'kelembapan';
  chartHistory: ChartPoint[];
  modeNotice: string | null;

  // Actions
  setMode: (mode: BlowerMode) => void;
  toggleFanManual: () => void;
  setDraftUpper: (val: number) => void;
  setDraftLower: (val: number) => void;
  setDraftDiff5: () => void;
  saveSettings: (userEmail: string) => void;
  cancelDraft: () => void;

  setTimerType: (type: 'once' | 'cycle') => void;
  setTimerOnHours: (hours: number) => void;
  setTimerOffHours: (hours: number) => void;
  toggleTimerSafety: () => void;
  startTimer: () => void;
  stopTimer: (reason?: string) => void;
  toggleTimerSpeedMultiplier: () => void;

  setChartTab: (tab: 'suhu' | 'kelembapan') => void;
  toggleNotifDrawer: () => void;
  setNotifDrawerOpen: (open: boolean) => void;
  markAllNotificationsRead: () => void;
  addNotification: (notif: Omit<NotificationItem, 'id' | 'timestamp' | 'read'>) => void;
  updateNotifPreference: (key: keyof DashboardState['notifPreferences'], value: boolean) => void;

  // Simulation controls
  toggleSensorSimulation: () => void;
  toggleEspSimulation: () => void;
  heatUpSimulation: () => void;

  // Real-time backend sync
  applyServerState: (data: any) => void;

  // Heartbeat internal ticks
  tickTelemetryData: (newT: number | null, newH: number | null) => void;
  tickSeconds: () => void;
}

const initialSettings: ServerSettings = api.getSettings();

export const useDashboardStore = create<DashboardState>((set, get) => ({
  // Default awal KOSONG saat sensor belum terhubung
  temperature: null,
  humidity: null,
  sensorOk: false,
  fanOn: false,
  mode: 'auto',
  espOnline: false,
  lastUpdateSecondsAgo: 0,
  lastDataTimestamp: 0,

  upperThreshold: initialSettings.upperThreshold,
  lowerThreshold: initialSettings.lowerThreshold,
  draftUpper: null,
  draftLower: null,
  savedVersion: initialSettings.version,
  isSettingsDirty: false,
  settingsNotice: null,

  timerType: 'once',
  timerOnHours: 1,
  timerOffHours: 2,
  timerSafety: true,
  timerRunning: false,
  timerPhase: 'nyala',
  timerRemainingSeconds: 3600,
  timerTotalSeconds: 3600,
  timerSpeedMultiplier: 1,

  notifications: [
    {
      id: 'init-1',
      type: 'system',
      title: 'Menunggu Sensor',
      message: 'Sistem siap. Menghubungkan ke sensor ESP32...',
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      read: false,
    },
  ],
  notifDrawerOpen: false,
  notifPreferences: {
    fanOn: true,
    sensorOff: true,
    tempHigh: true,
    espOffline: true,
    telegram: false,
  },

  activeChartTab: 'suhu',
  chartHistory: [],
  modeNotice: null,

  // Menerima update real-time dari backend WebSocket / REST
  applyServerState: (data) => {
    const prev = get();
    const updates: Partial<DashboardState> = {};

    if (data.temperature !== undefined) updates.temperature = data.temperature;
    if (data.humidity !== undefined) updates.humidity = data.humidity;
    if (data.sensorOk !== undefined) updates.sensorOk = data.sensorOk;
    if (data.espOnline !== undefined) updates.espOnline = data.espOnline;
    if (data.fanOn !== undefined) updates.fanOn = data.fanOn;
    if (data.mode !== undefined) updates.mode = data.mode;
    if (data.upperThreshold !== undefined && !prev.isSettingsDirty) updates.upperThreshold = data.upperThreshold;
    if (data.lowerThreshold !== undefined && !prev.isSettingsDirty) updates.lowerThreshold = data.lowerThreshold;
    // Jangan timpa savedVersion lokal dengan versi server in-memory yang baru restart (v1)
    if (data.chartHistory && Array.isArray(data.chartHistory)) {
      updates.chartHistory = data.chartHistory;
    }
    if (data.lastDataTimestamp) {
      updates.lastDataTimestamp = data.lastDataTimestamp;
      updates.lastUpdateSecondsAgo = Math.max(0, Math.floor((Date.now() - data.lastDataTimestamp) / 1000));
    }

    // Deteksi perubahan status online/offline untuk notifikasi otomatis
    if (data.espOnline !== undefined && data.espOnline !== prev.espOnline) {
      if (data.espOnline) {
        prev.addNotification({
          type: 'esp',
          title: 'Alat Utama Terhubung',
          message: 'ESP32 berhasil terhubung dan mulai mengirim data.',
        });
      } else {
        prev.addNotification({
          type: 'esp',
          title: 'Alat Utama Terputus',
          message: 'ESP32 tidak terhubung. Menunggu data sensor...',
        });
      }
    }

    set(updates);
  },

  setMode: (newMode: BlowerMode) => {
    // Ganti mode menghentikan timer yang berjalan dan mematikan blower
    set({
      mode: newMode,
      timerRunning: false,
      fanOn: false,
      modeNotice: `Mode ${newMode === 'auto' ? 'Otomatis' : newMode === 'manual' ? 'Manual' : 'Timer'} aktif`,
    });

    // Kirim ke backend
    fetch('/api/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'set_mode', mode: newMode }),
    }).catch(() => {});

    setTimeout(() => {
      if (get().modeNotice?.includes(newMode)) {
        set({ modeNotice: null });
      }
    }, 2200);
  },

  toggleFanManual: () => {
    const { mode, espOnline, fanOn, addNotification } = get();
    if (mode !== 'manual' || !espOnline) return;

    const nextState = !fanOn;
    set({ fanOn: nextState });

    // Kirim ke backend
    fetch('/api/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'toggle_fan' }),
    }).catch(() => {});

    if (nextState) {
      addNotification({
        type: 'fan',
        title: 'Blower Menyala',
        message: 'Blower dinyalakan manual oleh pengguna.',
      });
    }
  },

  setDraftUpper: (val: number) => {
    const cur = get();
    const curLower = cur.draftLower ?? cur.lowerThreshold;
    if (val < curLower + 3) return;
    if (val > 40) val = 40;
    set({
      draftUpper: val,
      isSettingsDirty: true,
    });
  },

  setDraftLower: (val: number) => {
    const cur = get();
    const curUpper = cur.draftUpper ?? cur.upperThreshold;
    if (val > curUpper - 3) return;
    if (val < 15) val = 15;
    set({
      draftLower: val,
      isSettingsDirty: true,
    });
  },

  setDraftDiff5: () => {
    const cur = get();
    const curLower = cur.draftLower ?? cur.lowerThreshold;
    let newUpper = curLower + 5;
    if (newUpper > 40) {
      newUpper = 40;
      const newLower = Math.max(15, newUpper - 5);
      set({ draftUpper: newUpper, draftLower: newLower, isSettingsDirty: true });
    } else {
      set({ draftUpper: newUpper, isSettingsDirty: true });
    }
  },

  saveSettings: (userEmail: string) => {
    const cur = get();
    const upper = cur.draftUpper ?? cur.upperThreshold;
    const lower = cur.draftLower ?? cur.lowerThreshold;

    if (upper - lower < 3) {
      set({ settingsNotice: 'Selisih suhu ambang atas dan bawah minimal 3°C.' });
      return;
    }

    try {
      const latestLocal = api.getSettings();
      const updated = api.saveSettings(latestLocal.version, upper, lower, userEmail);
      
      // Kirim sinkronisasi ke backend
      fetch('/api/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_settings',
          upper,
          lower,
          userEmail,
        }),
      }).catch(() => {});

      set({
        upperThreshold: updated.upperThreshold,
        lowerThreshold: updated.lowerThreshold,
        savedVersion: updated.version,
        draftUpper: null,
        draftLower: null,
        isSettingsDirty: false,
        settingsNotice: `Pengaturan disimpan: nyala di ${updated.upperThreshold}°, mati di ${updated.lowerThreshold}°`,
      });
      setTimeout(() => set({ settingsNotice: null }), 3000);
    } catch (err: any) {
      const reloaded = api.getSettings();
      set({
        upperThreshold: reloaded.upperThreshold,
        lowerThreshold: reloaded.lowerThreshold,
        savedVersion: reloaded.version,
        draftUpper: null,
        draftLower: null,
        isSettingsDirty: false,
        settingsNotice: err.message || 'Gagal menyimpan pengaturan',
      });
      setTimeout(() => set({ settingsNotice: null }), 4000);
    }
  },

  cancelDraft: () => {
    set({
      draftUpper: null,
      draftLower: null,
      isSettingsDirty: false,
    });
  },

  setTimerType: (type) => set({ timerType: type }),
  setTimerOnHours: (hours) => {
    const clamped = Math.min(12, Math.max(0.5, hours));
    set({
      timerOnHours: clamped,
      timerTotalSeconds: clamped * 3600,
      timerRemainingSeconds: clamped * 3600,
    });
  },
  setTimerOffHours: (hours) => {
    const clamped = Math.min(24, Math.max(0.5, hours));
    set({ timerOffHours: clamped });
  },
  toggleTimerSafety: () => set((s) => ({ timerSafety: !s.timerSafety })),

  startTimer: () => {
    const cur = get();
    if (!cur.espOnline) return;
    const totalSec = cur.timerOnHours * 3600;
    set({
      timerRunning: true,
      timerPhase: 'nyala',
      timerRemainingSeconds: totalSec,
      timerTotalSeconds: totalSec,
      fanOn: true,
    });
    cur.addNotification({
      type: 'fan',
      title: 'Blower Menyala (Timer)',
      message: `Timer ${cur.timerType === 'once' ? 'Sekali' : 'Berulang'} aktif selama ${cur.timerOnHours} jam.`,
    });
  },

  stopTimer: (reason) => {
    set({
      timerRunning: false,
      fanOn: false,
      timerPhase: 'mati',
    });
    if (reason) {
      get().addNotification({
        type: 'fan',
        title: 'Timer Selesai',
        message: reason,
      });
    }
  },

  toggleTimerSpeedMultiplier: () => {
    set((s) => ({
      timerSpeedMultiplier: s.timerSpeedMultiplier === 1 ? 60 : 1,
    }));
  },

  setChartTab: (tab) => set({ activeChartTab: tab }),
  toggleNotifDrawer: () => set((s) => ({ notifDrawerOpen: !s.notifDrawerOpen })),
  setNotifDrawerOpen: (open) => set({ notifDrawerOpen: open }),

  markAllNotificationsRead: () => {
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, read: true })),
    }));
  },

  addNotification: (item) => {
    const newNotif: NotificationItem = {
      id: 'n-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      read: false,
      ...item,
    };
    set((s) => ({
      notifications: [newNotif, ...s.notifications.slice(0, 49)],
    }));
  },

  updateNotifPreference: (key, val) => {
    set((s) => ({
      notifPreferences: { ...s.notifPreferences, [key]: val },
    }));
  },

  toggleSensorSimulation: () => {
    const cur = get();
    const nextOk = !cur.sensorOk;
    set({ sensorOk: nextOk });
    if (cur.espOnline) {
      fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          nextOk
            ? { t: cur.temperature ?? 27.5, h: cur.humidity ?? 68 }
            : { sensorOk: false, t: null, h: null }
        ),
      }).catch(() => {});
    }
    if (!nextOk) {
      cur.addNotification({
        type: 'sensor',
        title: 'Sensor Mati',
        message: 'Sensor tidak aktif, suhu dan kelembapan tidak terbaca.',
      });
    }
  },

  toggleEspSimulation: () => {
    const cur = get();
    const nextEsp = !cur.espOnline;
    const simT = cur.temperature ?? 27.5;
    const simH = cur.humidity ?? 68;
    set({
      espOnline: nextEsp,
      sensorOk: nextEsp ? true : false,
      temperature: nextEsp ? simT : null,
      humidity: nextEsp ? simH : null,
      fanOn: nextEsp ? cur.fanOn : false,
      timerRunning: false,
    });
    if (nextEsp) {
      fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ t: simT, h: simH }),
      }).catch(() => {});
      cur.addNotification({
        type: 'esp',
        title: 'Alat Utama Aktif',
        message: 'Alat utama terhubung kembali.',
      });
    } else {
      cur.addNotification({
        type: 'esp',
        title: 'Alat Utama Terputus',
        message: 'Alat utama (ESP32) terputus. Kontrol blower ditangguhkan.',
      });
    }
  },

  heatUpSimulation: () => {
    const cur = get();
    if (!cur.sensorOk || cur.temperature === null) return;
    const nextT = Math.min(42, Math.round((cur.temperature + 3) * 10) / 10);
    set({ temperature: nextT });
    if (cur.espOnline) {
      fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ t: nextT, h: cur.humidity ?? 65 }),
      }).catch(() => {});
    }
  },

  tickTelemetryData: (newT, newH) => {
    const cur = get();
    if (!cur.espOnline) return;

    // Mode otomatis blower logic
    let nextFanOn = cur.fanOn;
    if (cur.mode === 'auto' && cur.sensorOk && newT !== null) {
      if (newT >= cur.upperThreshold && !cur.fanOn) {
        nextFanOn = true;
        cur.addNotification({
          type: 'fan',
          title: 'Blower Menyala (Otomatis)',
          message: `Suhu mencapai ${newT.toFixed(1)}°C (ambang atas ${cur.upperThreshold}°C).`,
        });
      } else if (newT <= cur.lowerThreshold && cur.fanOn) {
        nextFanOn = false;
        cur.addNotification({
          type: 'fan',
          title: 'Blower Dimatikan (Otomatis)',
          message: `Suhu telah turun ke ${newT.toFixed(1)}°C (ambang bawah ${cur.lowerThreshold}°C).`,
        });
      }
    }

    set({
      temperature: cur.sensorOk ? newT : null,
      humidity: cur.sensorOk ? newH : null,
      fanOn: nextFanOn,
      lastUpdateSecondsAgo: 0,
      lastDataTimestamp: Date.now(),
    });
  },

  tickSeconds: () => {
    const cur = get();
    const nextAgo = Math.floor((Date.now() - cur.lastDataTimestamp) / 1000);

    // Timer processing
    if (cur.timerRunning && cur.mode === 'timer' && cur.espOnline) {
      const step = 1 * cur.timerSpeedMultiplier;
      const nextRemaining = cur.timerRemainingSeconds - step;

      // Pengaman check: jika pengaman aktif dan t >= atas+2, paksa nyala
      const safetyTriggered =
        cur.timerSafety && cur.sensorOk && cur.temperature !== null && cur.temperature >= cur.upperThreshold + 2;

      if (nextRemaining <= 0) {
        if (cur.timerType === 'once') {
          get().stopTimer('Timer selesai, blower dimatikan.');
          return;
        } else {
          // Cycle
          if (cur.timerPhase === 'nyala') {
            // Pindah ke fase mati
            const offSec = cur.timerOffHours * 3600;
            set({
              timerPhase: 'mati',
              timerRemainingSeconds: offSec,
              timerTotalSeconds: offSec,
              fanOn: safetyTriggered,
              lastUpdateSecondsAgo: nextAgo,
            });
          } else {
            // Pindah ke fase nyala
            const onSec = cur.timerOnHours * 3600;
            set({
              timerPhase: 'nyala',
              timerRemainingSeconds: onSec,
              timerTotalSeconds: onSec,
              fanOn: true,
              lastUpdateSecondsAgo: nextAgo,
            });
          }
          return;
        }
      }

      set({
        timerRemainingSeconds: nextRemaining,
        fanOn: cur.timerPhase === 'nyala' || safetyTriggered,
        lastUpdateSecondsAgo: nextAgo,
      });
      return;
    }

    set({ lastUpdateSecondsAgo: nextAgo });
  },
}));
