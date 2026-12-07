import { create } from 'zustand';
import type { BlowerMode } from '../../../lib/schemas';
import { api } from '../../../lib/api';

export interface NotificationItem {
  id: string;
  type: 'fan' | 'sensor' | 'temp' | 'esp' | 'system';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
}

export interface ChartPoint {
  ts?: number;
  t: number;
  h: number;
  label: string;
}

export interface BlowerStats {
  activeSecondsToday: number;
  cyclesToday: number;
  estimatedKwhToday: number;
}

const STORAGE_NOTIF_PREFS = 'aa_notif_prefs';

function loadNotifPreferences() {
  const defaults = {
    fanOn: true,
    sensorOff: true,
    tempHigh: true,
    espOffline: true,
    telegram: false,
  };
  try {
    const raw = localStorage.getItem(STORAGE_NOTIF_PREFS);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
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
  blowerStats: BlowerStats;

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
  saveSettings: () => Promise<void>;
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
  tickSeconds: () => void;
}

export const useDashboardStore = create<DashboardState>((set, get) => ({
  temperature: null,
  humidity: null,
  sensorOk: false,
  fanOn: false,
  mode: 'auto',
  espOnline: false,
  lastUpdateSecondsAgo: 0,
  lastDataTimestamp: 0,
  blowerStats: { activeSecondsToday: 0, cyclesToday: 0, estimatedKwhToday: 0 },

  upperThreshold: 30,
  lowerThreshold: 25,
  draftUpper: null,
  draftLower: null,
  savedVersion: 1,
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
  notifPreferences: loadNotifPreferences(),

  activeChartTab: 'suhu',
  chartHistory: [],
  modeNotice: null,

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
    if (typeof data.settingsVersion === 'number') updates.savedVersion = data.settingsVersion;
    if (Array.isArray(data.chartHistory)) updates.chartHistory = data.chartHistory;
    if (data.blowerStats) updates.blowerStats = data.blowerStats;

    if (data.timerType !== undefined) updates.timerType = data.timerType;
    if (data.timerOnHours !== undefined) updates.timerOnHours = data.timerOnHours;
    if (data.timerOffHours !== undefined) updates.timerOffHours = data.timerOffHours;
    if (data.timerSafety !== undefined) updates.timerSafety = data.timerSafety;
    if (data.timerRunning !== undefined) updates.timerRunning = data.timerRunning;
    if (data.timerPhase !== undefined) updates.timerPhase = data.timerPhase;
    if (data.timerRemainingSeconds !== undefined) updates.timerRemainingSeconds = data.timerRemainingSeconds;
    if (data.timerTotalSeconds !== undefined) updates.timerTotalSeconds = data.timerTotalSeconds;
    if (data.timerSpeedMultiplier !== undefined) updates.timerSpeedMultiplier = data.timerSpeedMultiplier;

    if (data.lastDataTimestamp) {
      updates.lastDataTimestamp = data.lastDataTimestamp;
      updates.lastUpdateSecondsAgo = Math.max(0, Math.floor((Date.now() - data.lastDataTimestamp) / 1000));
    }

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

    if (prev.timerRunning && data.timerRunning === false && data.mode === 'timer') {
      prev.addNotification({
        type: 'fan',
        title: 'Timer Selesai',
        message: 'Siklus timer selesai, blower dimatikan.',
      });
    }

    set(updates);
  },

  setMode: (newMode: BlowerMode) => {
    set({
      mode: newMode,
      timerRunning: false,
      fanOn: false,
      modeNotice: `Mode ${newMode === 'auto' ? 'Otomatis' : newMode === 'manual' ? 'Manual' : 'Timer'} aktif`,
    });

    api.sendCommand({ action: 'set_mode', mode: newMode }).catch((err: any) => {
      set({ modeNotice: err.message || 'Gagal mengubah mode' });
    });

    setTimeout(() => {
      if (get().modeNotice) {
        set({ modeNotice: null });
      }
    }, 2400);
  },

  toggleFanManual: () => {
    const { mode, espOnline, fanOn, addNotification } = get();
    if (mode !== 'manual' || !espOnline) return;

    const nextState = !fanOn;
    set({ fanOn: nextState });

    api.sendCommand({ action: 'toggle_fan' }).catch((err: any) => {
      set({ fanOn, modeNotice: err.message || 'Gagal mengontrol blower' });
    });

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
    set({ draftUpper: val, isSettingsDirty: true });
  },

  setDraftLower: (val: number) => {
    const cur = get();
    const curUpper = cur.draftUpper ?? cur.upperThreshold;
    if (val > curUpper - 3) return;
    if (val < 15) val = 15;
    set({ draftLower: val, isSettingsDirty: true });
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

  saveSettings: async () => {
    const cur = get();
    const upper = cur.draftUpper ?? cur.upperThreshold;
    const lower = cur.draftLower ?? cur.lowerThreshold;

    if (upper - lower < 3) {
      set({ settingsNotice: 'Selisih suhu ambang atas dan bawah minimal 3°C.' });
      return;
    }

    try {
      const updated = await api.sendCommand({
        action: 'save_settings',
        upper,
        lower,
        expectedVersion: cur.savedVersion,
      });

      set({
        upperThreshold: updated.upper,
        lowerThreshold: updated.lower,
        savedVersion: updated.version,
        draftUpper: null,
        draftLower: null,
        isSettingsDirty: false,
        settingsNotice: `Pengaturan disimpan: nyala di ${updated.upper}°, mati di ${updated.lower}°`,
      });
      setTimeout(() => set({ settingsNotice: null }), 3000);
    } catch (err: any) {
      try {
        const latest = await api.getSettings();
        set({
          upperThreshold: latest.upperThreshold,
          lowerThreshold: latest.lowerThreshold,
          savedVersion: latest.version,
          draftUpper: null,
          draftLower: null,
          isSettingsDirty: false,
          settingsNotice: err.message || 'Gagal menyimpan pengaturan',
        });
      } catch {
        set({ settingsNotice: err.message || 'Gagal terhubung ke server' });
      }
      setTimeout(() => set({ settingsNotice: null }), 4000);
    }
  },

  cancelDraft: () => {
    set({ draftUpper: null, draftLower: null, isSettingsDirty: false });
  },

  setTimerType: (type) => {
    set({ timerType: type });
    api.sendCommand({ action: 'set_timer_config', timerType: type }).catch(() => {});
  },

  setTimerOnHours: (hours) => {
    const clamped = Math.min(12, Math.max(0.5, hours));
    set({
      timerOnHours: clamped,
      timerTotalSeconds: clamped * 3600,
      timerRemainingSeconds: clamped * 3600,
    });
    api.sendCommand({ action: 'set_timer_config', timerOnHours: clamped }).catch(() => {});
  },

  setTimerOffHours: (hours) => {
    const clamped = Math.min(24, Math.max(0.5, hours));
    set({ timerOffHours: clamped });
    api.sendCommand({ action: 'set_timer_config', timerOffHours: clamped }).catch(() => {});
  },

  toggleTimerSafety: () => {
    const next = !get().timerSafety;
    set({ timerSafety: next });
    api.sendCommand({ action: 'set_timer_config', timerSafety: next }).catch(() => {});
  },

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
    api
      .sendCommand({
        action: 'start_timer',
        timerType: cur.timerType,
        timerOnHours: cur.timerOnHours,
        timerOffHours: cur.timerOffHours,
        timerSafety: cur.timerSafety,
      })
      .catch((err: any) => {
        set({ timerRunning: false, fanOn: false, modeNotice: err.message || 'Gagal menjalankan timer' });
      });
    cur.addNotification({
      type: 'fan',
      title: 'Blower Menyala (Timer)',
      message: `Timer ${cur.timerType === 'once' ? 'Sekali' : 'Berulang'} aktif selama ${cur.timerOnHours} jam.`,
    });
  },

  stopTimer: (reason) => {
    set({ timerRunning: false, fanOn: false, timerPhase: 'mati' });
    api.sendCommand({ action: 'stop_timer' }).catch(() => {});
    if (reason) {
      get().addNotification({
        type: 'fan',
        title: 'Timer Selesai',
        message: reason,
      });
    }
  },

  toggleTimerSpeedMultiplier: () => {
    const next = get().timerSpeedMultiplier === 1 ? 60 : 1;
    set({ timerSpeedMultiplier: next });
    api.sendCommand({ action: 'set_timer_config', timerSpeedMultiplier: next }).catch(() => {});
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
      id: 'n-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      read: false,
      ...item,
    };
    set((s) => ({
      notifications: [newNotif, ...s.notifications.slice(0, 49)],
    }));
  },

  updateNotifPreference: (key, val) => {
    set((s) => {
      const next = { ...s.notifPreferences, [key]: val };
      try {
        localStorage.setItem(STORAGE_NOTIF_PREFS, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return { notifPreferences: next };
    });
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
      sensorOk: nextEsp,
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
      api.sendCommand({ action: 'reset_sensor' }).catch(() => {});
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

  tickSeconds: () => {
    const cur = get();
    const nextAgo = cur.lastDataTimestamp ? Math.max(0, Math.floor((Date.now() - cur.lastDataTimestamp) / 1000)) : 0;
    set({ lastUpdateSecondsAgo: nextAgo });
  },
}));
