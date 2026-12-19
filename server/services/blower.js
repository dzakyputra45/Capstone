// Logika blower: mode otomatis/manual/timer, perintah dari web, data dari ESP32, dan status untuk layar.
import { ESP_TIMEOUT_MS } from '../config.js';
import { clockLabel } from '../lib/clock.js';
import { fail, ok } from '../lib/result.js';
import { escapeHtml } from '../lib/security.js';
import { createReadingFilter } from '../domain/sensor.js';
import { parseThresholds, THRESHOLD_RULE } from '../domain/thresholds.js';
import { advanceTimer } from '../domain/timer.js';
import { appendAudit, BLOWER_TOTAL_KW, ensureDailyEntry, ROLE, ROLES } from '../repositories/store.js';
import { ctx, db, markDirty, state, syncDbFromState } from '../repositories/request-data.js';
import { sendAlert } from './notifications.js';

const MODES = ['auto', 'manual', 'timer'];
const TIMER_TYPES = ['once', 'cycle'];
const MAX_TIMER_CATCHUP_SECONDS = 120; // samakan dengan domain/timer.js
const HEAT_SPIKE_GAP_MS = 5 * 60 * 1000;
const MAX_ON_SECONDS_PER_READING = 30;

const halfHours = (value, min, max) => Math.min(max, Math.max(min, Math.round(value * 2) / 2));

/** Mengubah blower dan menghitung berapa kali blower dinyalakan hari ini. */
function setFanState(nextFanOn) {
  const prev = state.fanOn;
  state.fanOn = Boolean(nextFanOn);
  if (!prev && state.fanOn) {
    ensureDailyEntry(db).blowerCycles += 1;
    markDirty();
  }
}

// ── Status ESP32 ────────────────────────────────────────────
function espIsFresh(now = Date.now()) {
  return Boolean(state.lastDataTimestamp) && now - state.lastDataTimestamp < ESP_TIMEOUT_MS;
}

function markEspOffline() {
  state.espOnline = false;
  state.sensorOk = false;
  state.temperature = null;
  state.humidity = null;
  setFanState(false);
  state.timerRunning = false;
  syncDbFromState();
  console.log('[ESP32] Tidak ada data: Status diubah ke OFFLINE & data sensor dikosongkan.');
  sendAlert('espOffline', `🔴 <b>Alat Utama Terputus</b>\nESP32 greenhouse offline atau tidak mengirim data lebih dari ${ESP_TIMEOUT_MS / 1000} detik.`);
}

/** Tidak ada timer yang menunggu: status offline baru diketahui saat ada permintaan berikutnya. */
export function reconcileEsp() {
  if ((state.espOnline || state.sensorOk) && !espIsFresh()) markEspOffline();
}

export const isEspOnline = () => state.espOnline;

// ── Timer & mode otomatis ───────────────────────────────────
function tickTimer() {
  if (!state.timerRunning) return;
  const hot = state.sensorOk && state.temperature !== null && state.temperature >= state.upperThreshold + 2;
  const { fanOn } = advanceTimer(state, Date.now(), hot);
  if (fanOn !== null) setFanState(fanOn);
  syncDbFromState();
}

/** Mode otomatis: nyala di ambang atas, mati di ambang bawah, di antaranya tetap. */
function evaluateAutoBlower() {
  if (state.mode !== 'auto') return;
  if (!state.sensorOk || state.temperature === null) return;

  if (state.temperature >= state.upperThreshold && !state.fanOn) {
    setFanState(true);
    console.log(`[AUTO] Blower NYALA: Suhu ${state.temperature}°C >= Ambang Atas ${state.upperThreshold}°C`);
    sendAlert('fanOn', `🌀 <b>Blower Menyala (Otomatis)</b>\nSuhu greenhouse mencapai <b>${state.temperature}°C</b> (batas atas ${state.upperThreshold}°C).`);
  } else if (state.temperature <= state.lowerThreshold && state.fanOn) {
    setFanState(false);
    console.log(`[AUTO] Blower MATI: Suhu ${state.temperature}°C <= Ambang Bawah ${state.lowerThreshold}°C`);
  }
}

// ── Status untuk layar ──────────────────────────────────────
/**
 * Status untuk dashboard dan layar tamu tanpa login: jangan masukkan data pengguna di sini.
 * Alat yang sudah lama diam dianggap offline walau belum dicatat, dan sisa timer dihitung sampai saat ini.
 */
export function getPublicState() {
  const today = ensureDailyEntry(db);
  const activeSecondsToday = today.blowerOnSeconds || 0;
  const view = {
    temperature: state.temperature,
    humidity: state.humidity,
    sensorOk: state.sensorOk,
    espOnline: state.espOnline,
    fanOn: state.fanOn,
    mode: state.mode,
    upperThreshold: state.upperThreshold,
    lowerThreshold: state.lowerThreshold,
    settingsVersion: state.settingsVersion,
    lastDataTimestamp: state.lastDataTimestamp,
    timerType: state.timerType,
    timerOnHours: state.timerOnHours,
    timerOffHours: state.timerOffHours,
    timerSafety: state.timerSafety,
    timerRunning: state.timerRunning,
    timerPhase: state.timerPhase,
    timerRemainingSeconds: state.timerRemainingSeconds,
    timerTotalSeconds: state.timerTotalSeconds,
    timerSpeedMultiplier: state.timerSpeedMultiplier,
    blowerStats: {
      activeSecondsToday,
      cyclesToday: today.blowerCycles || 0,
      estimatedKwhToday: Math.round((activeSecondsToday / 3600) * BLOWER_TOTAL_KW * 100) / 100,
    },
  };

  if ((state.espOnline || state.sensorOk) && !espIsFresh()) {
    Object.assign(view, { espOnline: false, sensorOk: false, temperature: null, humidity: null, fanOn: false, timerRunning: false });
  } else if (state.timerRunning && state.mode === 'timer') {
    const real = Math.min(MAX_TIMER_CATCHUP_SECONDS, Math.max(0, (Date.now() - state.timerTickedAt) / 1000));
    view.timerRemainingSeconds = Math.max(0, Math.round(state.timerRemainingSeconds - real * state.timerSpeedMultiplier));
  }
  return view;
}

export function getSettings() {
  return ok({
    version: state.settingsVersion,
    upperThreshold: state.upperThreshold,
    lowerThreshold: state.lowerThreshold,
    updatedBy: state.settingsUpdatedBy,
    updatedAt: state.settingsUpdatedAt,
  });
}

// ── Perintah dari web ───────────────────────────────────────
function setMode({ mode }, actor, ip) {
  if (!MODES.includes(mode)) return fail(400, 'Mode tidak valid');
  state.mode = mode;
  state.timerRunning = false;
  if (mode !== 'manual') setFanState(false);
  evaluateAutoBlower();
  syncDbFromState();
  appendAudit(db, actor.username, 'BLOWER_MODE', `Mode blower diubah ke ${mode}`, ip);
  return ok({ ok: true, mode: state.mode, fan: state.fanOn });
}

function toggleFan(_payload, actor, ip) {
  if (state.mode !== 'manual' || !state.espOnline) {
    return fail(400, 'Blower hanya dapat diubah saat mode manual dan ESP online');
  }
  setFanState(!state.fanOn);
  syncDbFromState();
  appendAudit(db, actor.username, 'BLOWER_COMMAND', `Blower manual diubah ke ${state.fanOn ? 'ON' : 'OFF'}`, ip);
  if (state.fanOn) {
    sendAlert('fanOn', `🌀 <b>Blower Menyala (Manual)</b>\nBlower dinyalakan secara manual oleh <b>${escapeHtml(actor.name)}</b>.`);
  }
  return ok({ ok: true, fan: state.fanOn });
}

function setTimerConfig({ timerType, timerOnHours, timerOffHours, timerSafety, timerSpeedMultiplier }) {
  if (timerType && TIMER_TYPES.includes(timerType) && !state.timerRunning) {
    state.timerType = timerType;
  }
  if (typeof timerOnHours === 'number' && !state.timerRunning) {
    state.timerOnHours = halfHours(timerOnHours, 0.5, 12);
    state.timerTotalSeconds = Math.round(state.timerOnHours * 3600);
    state.timerRemainingSeconds = state.timerTotalSeconds;
  }
  if (typeof timerOffHours === 'number' && !state.timerRunning) {
    state.timerOffHours = halfHours(timerOffHours, 0.5, 24);
  }
  if (typeof timerSafety === 'boolean') state.timerSafety = timerSafety;
  if (timerSpeedMultiplier === 1 || timerSpeedMultiplier === 60) state.timerSpeedMultiplier = timerSpeedMultiplier;
  syncDbFromState();
  return ok({ ok: true });
}

function startTimer(payload, actor, ip) {
  if (!state.espOnline) return fail(400, 'ESP32 offline, timer tidak dapat dijalankan');
  state.mode = 'timer';
  if (payload.timerType && TIMER_TYPES.includes(payload.timerType)) state.timerType = payload.timerType;
  if (typeof payload.timerOnHours === 'number') state.timerOnHours = halfHours(payload.timerOnHours, 0.5, 12);
  if (typeof payload.timerOffHours === 'number') state.timerOffHours = halfHours(payload.timerOffHours, 0.5, 24);
  if (typeof payload.timerSafety === 'boolean') state.timerSafety = payload.timerSafety;

  const totalSec = Math.round(state.timerOnHours * 3600);
  state.timerRunning = true;
  state.timerTickedAt = Date.now();
  state.timerPhase = 'nyala';
  state.timerTotalSeconds = totalSec;
  state.timerRemainingSeconds = totalSec;
  setFanState(true);
  syncDbFromState();
  appendAudit(db, actor.username, 'BLOWER_TIMER_START', `Timer ${state.timerType} dimulai (${state.timerOnHours} jam nyala)`, ip);
  sendAlert(
    'fanOn',
    `⏱️ <b>Blower Menyala (Timer)</b>\nTimer ${state.timerType === 'once' ? 'Sekali' : 'Berulang'} dijalankan selama ${state.timerOnHours} jam oleh <b>${escapeHtml(actor.name)}</b>.`
  );
  return ok({ ok: true, fan: state.fanOn, timerRunning: true });
}

function stopTimer(_payload, actor, ip) {
  state.timerRunning = false;
  state.timerPhase = 'mati';
  setFanState(false);
  syncDbFromState();
  appendAudit(db, actor.username, 'BLOWER_TIMER_STOP', 'Timer blower dihentikan oleh pengguna', ip);
  return ok({ ok: true, fan: state.fanOn, timerRunning: false });
}

function saveThresholds(payload, actor, ip) {
  const thresholds = parseThresholds(payload.upper, payload.lower);
  if (!thresholds) return fail(400, THRESHOLD_RULE);
  const { expectedVersion } = payload;
  if (expectedVersion !== undefined && expectedVersion !== state.settingsVersion) {
    return fail(409, `Konflik pengaturan: Terakhir diubah oleh ${state.settingsUpdatedBy} (v${state.settingsVersion}). Nilai dimuat ulang.`);
  }
  state.upperThreshold = thresholds.upper;
  state.lowerThreshold = thresholds.lower;
  state.settingsVersion += 1;
  state.settingsUpdatedBy = actor.username;
  state.settingsUpdatedAt = new Date().toISOString();
  evaluateAutoBlower();
  syncDbFromState();
  appendAudit(
    db,
    actor.username,
    'UPDATE_SETTINGS',
    `Ambang diubah: Nyala ${thresholds.upper}°C, Mati ${thresholds.lower}°C (v${state.settingsVersion})`,
    ip
  );
  return ok({
    ok: true,
    version: state.settingsVersion,
    upper: state.upperThreshold,
    lower: state.lowerThreshold,
    updatedBy: state.settingsUpdatedBy,
    updatedAt: state.settingsUpdatedAt,
  });
}

/** Perintah yang dikenali, peran yang boleh menjalankannya, dan pesan bila ditolak. */
const COMMANDS = {
  set_mode: { run: setMode, roles: ROLES, denied: 'Hanya Owner atau Pegawai yang dapat mengubah mode blower' },
  toggle_fan: { run: toggleFan, roles: ROLES, denied: 'Hanya Owner atau Pegawai yang dapat mengontrol blower' },
  set_timer_config: { run: setTimerConfig, roles: ROLES, denied: 'Hanya Owner atau Pegawai yang dapat mengatur timer' },
  start_timer: { run: startTimer, roles: ROLES, denied: 'Hanya Owner atau Pegawai yang dapat menjalankan timer' },
  stop_timer: { run: stopTimer, roles: ROLES, denied: 'Hanya Owner atau Pegawai yang dapat menghentikan timer' },
  save_settings: { run: saveThresholds, roles: [ROLE.OWNER], denied: 'Hanya Owner yang dapat mengubah ambang suhu otomatis' },
};

export function executeCommand(action, payload, actor, ip) {
  const command = Object.hasOwn(COMMANDS, action) ? COMMANDS[action] : null;
  if (!command) return fail(400, 'Action tidak dikenali');
  if (!command.roles.includes(actor?.role)) return fail(403, command.denied);
  return command.run(payload, actor, ip);
}

// ── Data dari ESP32 ─────────────────────────────────────────
/** Jawaban untuk ESP32: perintah blower dan ambang terbaru untuk kontrol cadangan. */
const deviceReply = (extra = {}) => ({
  ok: true,
  ...extra,
  fan: state.fanOn,
  mode: state.mode,
  upperThreshold: state.upperThreshold,
  lowerThreshold: state.lowerThreshold,
});

function recordSensorError() {
  state.espOnline = true;
  state.sensorOk = false;
  state.temperature = null;
  state.humidity = null;
  state.lastDataTimestamp = Date.now();
  db.device.lastSeen = new Date().toISOString();
  syncDbFromState();
  sendAlert('sensorOff', '⚠️ <b>Sensor Suhu Tidak Terbaca</b>\nESP32 terhubung, namun pembacaan sensor gagal.');
  return ok({ ok: true, status: 'sensor_error_received', fan: state.fanOn, mode: state.mode });
}

/** Menambah bacaan ke rekap harian untuk laporan. */
function addToDailySummary(wasOffline, prevSeenAt) {
  const today = ensureDailyEntry(db);
  // Lama blower menyala dihitung dari selang antar data (maksimal 30 detik per data)
  if (!wasOffline && state.fanOn && prevSeenAt) {
    today.blowerOnSeconds += Math.round(Math.min(MAX_ON_SECONDS_PER_READING, (state.lastDataTimestamp - prevSeenAt) / 1000));
  }
  today.sumTemp += state.temperature;
  today.sumHum += state.humidity;
  today.count += 1;
  today.maxTemp = today.maxTemp === null ? state.temperature : Math.max(today.maxTemp, state.temperature);
  today.minTemp = today.minTemp === null ? state.temperature : Math.min(today.minTemp, state.temperature);
  if (state.temperature > state.upperThreshold && Date.now() - (today.lastSpikeTs || 0) >= HEAT_SPIKE_GAP_MS) {
    today.heatSpikes += 1;
    today.lastSpikeTs = Date.now();
  }
}

/** Satu titik grafik per menit; titik disimpan di akhir permintaan. */
function addChartPoint() {
  const ts = state.lastDataTimestamp;
  const minute = Math.floor(ts / 60_000);
  if (db.live.lastChartMinute !== minute) {
    db.live.lastChartMinute = minute;
    ctx.pendingChartPoints.push({ ts, t: state.temperature, h: state.humidity, label: clockLabel(new Date(ts)) });
  }
}

/** Data suhu dan kelembapan dari ESP32. Menerima { t, h } atau { sensorOk: false }. */
export function recordTelemetry(body = {}) {
  tickTimer();
  const rawT = body.t ?? body.temperature ?? body.temp;
  const rawH = body.h ?? body.humidity ?? body.hum;
  if (body.sensorOk === false || rawT === null || rawH === null) return recordSensorError();

  const t = typeof rawT === 'string' ? parseFloat(rawT) : rawT;
  const h = typeof rawH === 'string' ? parseFloat(rawH) : rawH;
  if (typeof t !== 'number' || isNaN(t) || typeof h !== 'number' || isNaN(h)) {
    return fail(400, 'Data suhu dan kelembapan harus berupa angka. Contoh: { "t": 28.5, "h": 65 }');
  }
  if (t < -20 || t > 70 || h < 0 || h > 100) {
    return fail(400, 'Nilai di luar rentang wajar (t: -20..70, h: 0..100)');
  }

  const filter = createReadingFilter(db.live.badReadings || 0);
  const reading = filter(t, h);
  db.live.badReadings = filter.badCount();
  markDirty();
  if (reading !== 'ok') {
    console.warn(`[ESP32] Salah baca diabaikan -> Suhu: ${t}°C, Kelembapan: ${h}%`);
    if (reading === 'failed') return recordSensorError();
    if (state.espOnline) {
      state.lastDataTimestamp = Date.now();
      syncDbFromState();
    }
    // Tetap 200 agar ESP32 tidak mengira server terputus
    return ok(deviceReply({ status: 'reading_ignored' }));
  }

  const wasOffline = !state.espOnline;
  const prevSeenAt = state.lastDataTimestamp;
  state.temperature = Math.round(t * 10) / 10;
  state.humidity = Math.round(h * 10) / 10;
  state.sensorOk = true;
  state.espOnline = true;
  state.lastDataTimestamp = Date.now();
  db.device.lastSeen = new Date().toISOString();
  addToDailySummary(wasOffline, prevSeenAt);

  if (wasOffline) {
    sendAlert('espOffline', `🟢 <b>Alat Utama Aktif</b>\nESP32 terhubung ke server.\nSuhu: <b>${state.temperature}°C</b> | Kelembapan: <b>${state.humidity}%</b>`);
  }
  evaluateAutoBlower();
  if (state.temperature >= state.upperThreshold) {
    sendAlert(
      'tempHigh',
      `🔥 <b>Peringatan Suhu Tinggi</b>\nSuhu greenhouse: <b>${state.temperature}°C</b> | Kelembapan: <b>${state.humidity}%</b>\nMelewati ambang batas ${state.upperThreshold}°C.`
    );
  }
  addChartPoint();
  syncDbFromState();
  console.log(`[ESP32] Diterima -> Suhu: ${state.temperature}°C, Kelembapan: ${state.humidity}%, Blower: ${state.fanOn ? 'ON' : 'OFF'}`);
  return ok(deviceReply());
}

/** Tanda hidup dari ESP32 tanpa data sensor. */
export function recordHeartbeat() {
  tickTimer();
  const wasOffline = !state.espOnline;
  state.espOnline = true;
  state.lastDataTimestamp = Date.now();
  db.device.lastSeen = new Date().toISOString();
  syncDbFromState();
  if (wasOffline) console.log('[ESP32] Online kembali melalui heartbeat');
  return ok(deviceReply());
}
