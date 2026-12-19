// ============================================================
// Anggrek Astuti – Backend Server
// REST API untuk ESP32 Sensor, Blower Control & Auth
// ============================================================

import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  coreOf,
  hydrateDb,
  ensureDailyEntry,
  appendAudit,
  hashPassword,
  verifyPassword,
  sanitizeUser,
  MIN_PASSWORD_LEN,
  MAX_PASSWORD_LEN,
  BLOWER_TOTAL_KW,
  ROLES,
} from './store.js';
import { cleanUsername, generateTempPassword, isServerComputer, isValidUsername, USERNAME_RULE } from './account.js';
import { clearFailures, lockedMinutes, loginLimits, recordFailure } from './login-guard.js';
import { escapeHtml, logMessage, SECURITY_HEADERS, secretsMatch, sha256 } from './security.js';
import { createStorage } from './storage.js';
import { normalizeBasePath } from './base-path.js';
import { getBotInfo, networkErrorText, TELEGRAM_TIMEOUT_MS } from './telegram.js';
import { clockLabel, zonedParts } from './clock.js';
import { advanceTimer } from './timer.js';
import { createReadingFilter } from './sensor.js';
import { parseThresholds, THRESHOLD_RULE } from './thresholds.js';
import { dailyCsv, dailyReport, monthlyCsv, monthlyReport } from './reports.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TELEGRAM_CONFIG_PATH = path.join(__dirname, 'telegram-config.json');
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const DB_PATH = process.env.DATA_FILE || path.join(__dirname, 'data', 'db.json');

const app = express();
const PORT = process.env.PORT || 3001;

// Di Vercel, alamat asli pengunjung ada di header X-Forwarded-For
app.set('trust proxy', Boolean(process.env.VERCEL));
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set(SECURITY_HEADERS);
  next();
});
// Folder tempat aplikasi dipasang, misalnya BASE_PATH=/anggria/. Samakan dengan VITE_BASE_PATH saat build.
// Awalan folder dibuang di sini, jadi semua route di bawah tetap ditulis dari "/".
const BASE_PATH = normalizeBasePath(process.env.BASE_PATH);
if (BASE_PATH !== '/') {
  app.use((req, res, next) => {
    if (req.path === BASE_PATH.slice(0, -1)) return res.redirect(301, BASE_PATH);
    if (!req.url.startsWith(BASE_PATH)) return res.status(404).json({ error: 'Alamat tidak ditemukan' });
    req.url = req.url.slice(BASE_PATH.length - 1);
    next();
  });
}
app.use(express.json({ limit: '20kb' }));

// ── Data per permintaan ─────────────────────────────────────
// Di Vercel tidak ada memori yang bertahan antar permintaan, jadi setiap permintaan
// memuat data dari penyimpanan, memprosesnya, lalu menyimpannya sebelum membalas.
const db = {};
const state = {};
let dirty = false;
let pendingChartPoints = [];
let pendingTasks = []; // pengiriman Telegram yang harus selesai sebelum membalas

// Menandai data berubah; penyimpanan dilakukan sekali di akhir permintaan
function scheduleSaveDb() {
  dirty = true;
}

// ESP32 mengirim data tiap ~10 detik. Tanpa data selama ini, alat dianggap offline.
const ESP_TIMEOUT_MS = Number(process.env.ESP_TIMEOUT_MS) || 45_000;
const CHART_CACHE_MS = 20_000;
const CHART_MAX_POINTS = 1440;

function buildState(d) {
  const { settings, blower, live } = d;
  const onSeconds = Math.round((blower.timerOnHours || 1) * 3600);
  return {
    temperature: live.temperature,
    humidity: live.humidity,
    sensorOk: live.sensorOk,
    espOnline: live.espOnline,
    lastDataTimestamp: live.lastDataTimestamp,

    fanOn: Boolean(blower.fanOn),
    mode: blower.mode || 'auto',
    timerType: blower.timerType || 'once',
    timerOnHours: blower.timerOnHours || 1,
    timerOffHours: blower.timerOffHours || 2,
    timerSafety: blower.timerSafety !== false,
    timerRunning: Boolean(blower.timerRunning),
    timerPhase: blower.timerPhase || 'nyala',
    timerRemainingSeconds: blower.timerRemainingSeconds ?? onSeconds,
    timerTotalSeconds: blower.timerTotalSeconds ?? onSeconds,
    timerSpeedMultiplier: blower.timerSpeedMultiplier === 60 ? 60 : 1,
    timerTickedAt: blower.timerTickedAt || Date.now(),

    upperThreshold: settings.upperThreshold ?? 30,
    lowerThreshold: settings.lowerThreshold ?? 25,
    settingsVersion: settings.settingsVersion ?? 1,
    settingsUpdatedBy: settings.settingsUpdatedBy || 'Sistem',
    settingsUpdatedAt: settings.settingsUpdatedAt || new Date().toISOString(),
  };
}

function syncDbFromState() {
  db.settings = {
    upperThreshold: state.upperThreshold,
    lowerThreshold: state.lowerThreshold,
    settingsVersion: state.settingsVersion,
    settingsUpdatedBy: state.settingsUpdatedBy,
    settingsUpdatedAt: state.settingsUpdatedAt,
  };
  db.blower = {
    mode: state.mode,
    fanOn: state.fanOn,
    timerType: state.timerType,
    timerOnHours: state.timerOnHours,
    timerOffHours: state.timerOffHours,
    timerSafety: state.timerSafety,
    timerRunning: state.timerRunning,
    timerPhase: state.timerPhase,
    timerRemainingSeconds: state.timerRemainingSeconds,
    timerTotalSeconds: state.timerTotalSeconds,
    timerSpeedMultiplier: state.timerSpeedMultiplier,
    timerTickedAt: state.timerTickedAt,
  };
  db.live = {
    ...db.live,
    temperature: state.temperature,
    humidity: state.humidity,
    sensorOk: state.sensorOk,
    espOnline: state.espOnline,
    lastDataTimestamp: state.lastDataTimestamp,
  };
  dirty = true;
}

function setFanState(nextFanOn) {
  const prev = state.fanOn;
  state.fanOn = Boolean(nextFanOn);
  if (!prev && state.fanOn) {
    const today = ensureDailyEntry(db);
    today.blowerCycles += 1;
    scheduleSaveDb();
  }
}

// ── Konfigurasi & Helper Telegram Bot ───────────────────────
const DEFAULT_TELEGRAM_CONFIG = {
  botToken: process.env.TELEGRAM_BOT_TOKEN || '',
  botUsername: '',
  botName: '',
  recipients: process.env.TELEGRAM_CHAT_ID
    ? process.env.TELEGRAM_CHAT_ID.split(',').map((s) => s.trim()).filter(Boolean).map((id) => ({ chatId: id, label: '' }))
    : [],
  enabled: false,
  preferences: {
    fanOn: true,
    sensorOff: true,
    tempHigh: true,
    espOffline: true,
  },
};

function normalizeRecipients(input, fallbackChatId = '') {
  const list = [];
  const seen = new Set();

  const add = (chatId, label = '') => {
    const cleanId = String(chatId || '').trim();
    if (!cleanId || seen.has(cleanId)) return;
    seen.add(cleanId);
    list.push({ chatId: cleanId.slice(0, 40), label: String(label || '').trim().slice(0, 40) });
  };

  if (Array.isArray(input)) {
    for (const item of input) {
      if (typeof item === 'string') {
        add(item);
      } else if (item && typeof item === 'object') {
        add(item.chatId, item.label);
      }
    }
  }

  if (typeof fallbackChatId === 'string' && fallbackChatId.trim()) {
    fallbackChatId.split(',').forEach((part) => add(part));
  }

  return list;
}

function loadTelegramConfig() {
  try {
    if (fs.existsSync(TELEGRAM_CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(TELEGRAM_CONFIG_PATH, 'utf-8'));
      const recipients = normalizeRecipients(parsed.recipients, parsed.chatId);
      return {
        ...DEFAULT_TELEGRAM_CONFIG,
        ...parsed,
        recipients,
        preferences: { ...DEFAULT_TELEGRAM_CONFIG.preferences, ...(parsed.preferences || {}) },
      };
    }
  } catch (err) {
    console.error('[Telegram] Gagal membaca telegram-config.json:', err.message);
  }
  return {
    ...DEFAULT_TELEGRAM_CONFIG,
    recipients: [...DEFAULT_TELEGRAM_CONFIG.recipients],
    preferences: { ...DEFAULT_TELEGRAM_CONFIG.preferences },
  };
}

// Disimpan bersama data lain: file tidak bisa ditulis di Vercel
function saveTelegramConfig(cfg) {
  db.telegram = {
    botToken: cfg.botToken,
    botUsername: cfg.botUsername || '',
    botName: cfg.botName || '',
    recipients: normalizeRecipients(cfg.recipients),
    enabled: Boolean(cfg.enabled),
    preferences: cfg.preferences,
  };
  telegramConfig = db.telegram;
  scheduleSaveDb();
}

let telegramConfig = null; // diisi dari data tersimpan di setiap permintaan
const TELEGRAM_ALERT_COOLDOWN_MS = 5 * 60 * 1000;

// Di Vercel cukup sekali, supaya tidak melewati batas waktu kunci database
const verifyTelegramBotToken = (botToken) => getBotInfo(botToken, { tries: process.env.VERCEL ? 1 : 3 });

async function sendTelegramToChat(botToken, chatId, text, timeoutMs) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      const desc = data.description || `HTTP ${res.status}`;
      const friendly =
        /chat not found|initiate conversation|blocked/i.test(desc)
          ? `${desc} (pastikan akun ini sudah klik /start di bot)`
          : desc;
      return { ok: false, chatId, error: friendly };
    }
    return { ok: true, chatId };
  } catch (err) {
    return { ok: false, chatId, error: networkErrorText(err) };
  }
}

async function sendTelegramMessage(text, timeoutMs = TELEGRAM_TIMEOUT_MS) {
  const recipients = normalizeRecipients(telegramConfig.recipients, telegramConfig.chatId);
  if (!telegramConfig.botToken || recipients.length === 0) {
    return { ok: false, error: 'Bot Token atau akun Telegram tujuan belum diisi.', sentCount: 0, total: 0, failed: [] };
  }

  const results = await Promise.all(
    recipients.map((r) => sendTelegramToChat(telegramConfig.botToken, r.chatId, text, timeoutMs))
  );

  const succeeded = results.filter((r) => r.ok);
  const failed = results.filter((r) => !r.ok);

  if (succeeded.length === 0) {
    return {
      ok: false,
      error: failed.map((f) => `${f.chatId}: ${f.error}`).join('; '),
      sentCount: 0,
      total: results.length,
      failed,
    };
  }

  return {
    ok: true,
    sentCount: succeeded.length,
    total: results.length,
    failed,
  };
}

function sendTelegramAlert(type, text) {
  if (!telegramConfig.enabled) return;
  const recipients = normalizeRecipients(telegramConfig.recipients, telegramConfig.chatId);
  if (!telegramConfig.botToken || recipients.length === 0) return;
  if (telegramConfig.preferences && telegramConfig.preferences[type] === false) return;

  if (type === 'tempHigh' || type === 'sensorOff') {
    const now = Date.now();
    if (now - (db.telegramCooldowns[type] || 0) < TELEGRAM_ALERT_COOLDOWN_MS) return;
    db.telegramCooldowns[type] = now;
    scheduleSaveDb();
  }

  // Harus selesai sebelum membalas: fungsi Vercel dihentikan setelah balasan terkirim
  pendingTasks.push(sendTelegramMessage(text).then((r) => {
    if (!r.ok) {
      console.warn(`[Telegram] Gagal kirim (${type}): ${r.error}`);
    } else if (r.failed && r.failed.length > 0) {
      console.warn(
        `[Telegram] Notifikasi (${type}) terkirim ke ${r.sentCount}/${r.total} akun. Gagal: ${r.failed.map((f) => `${f.chatId} (${f.error})`).join(', ')}`
      );
    } else {
      console.log(`[Telegram] Notifikasi (${type}) terkirim ke ${r.sentCount} akun.`);
    }
  }));
}

// ── Auth & RBAC Helpers ─────────────────────────────────────
function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
}

function resolveSession(token) {
  if (!token) return null;
  // Data hanya menyimpan hash token, jadi data yang bocor tidak bisa dipakai untuk masuk
  const key = sha256(token);
  if (!Object.hasOwn(db.sessions, key)) return null;
  const sess = db.sessions[key];
  const user = db.users.find((u) => u.id === sess.userId);
  if (!user || !user.isActive) return null;
  return { token, key, sess, user };
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  const resolved = resolveSession(token);
  if (!resolved) {
    return res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan masuk ulang.' });
  }
  req.auth = resolved;
  next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.auth) {
      return res.status(401).json({ error: 'Autentikasi diperlukan' });
    }
    if (!allowedRoles.includes(req.auth.user.role)) {
      return res.status(403).json({ error: `Akses ditolak. Hanya untuk peran: ${allowedRoles.join(', ')}` });
    }
    next();
  };
}

// ── Status ESP32, Timer & Blower Otomatis ───────────────────
function espIsFresh(now = Date.now()) {
  return Boolean(state.lastDataTimestamp) && now - state.lastDataTimestamp < ESP_TIMEOUT_MS;
}

function markEspOffline() {
  if (state.espOnline || state.sensorOk) {
    state.espOnline = false;
    state.sensorOk = false;
    state.temperature = null;
    state.humidity = null;
    setFanState(false);
    state.timerRunning = false;
    syncDbFromState();
    console.log('[ESP32] Tidak ada data: Status diubah ke OFFLINE & data sensor dikosongkan.');
    sendTelegramAlert(
      'espOffline',
      `🔴 <b>Alat Utama Terputus</b>\nESP32 greenhouse offline atau tidak mengirim data lebih dari ${ESP_TIMEOUT_MS / 1000} detik.`
    );
  }
}

// Tidak ada timer yang menunggu: status offline baru diketahui saat ada permintaan berikutnya
function reconcileEsp() {
  if ((state.espOnline || state.sensorOk) && !espIsFresh()) markEspOffline();
}

function tickTimer() {
  if (!state.timerRunning) return;
  const hot = state.sensorOk && state.temperature !== null && state.temperature >= state.upperThreshold + 2;
  const { fanOn } = advanceTimer(state, Date.now(), hot);
  if (fanOn !== null) setFanState(fanOn);
  syncDbFromState();
}

function evaluateAutoBlower() {
  if (state.mode !== 'auto') return;
  if (!state.sensorOk || state.temperature === null) return;

  if (state.temperature >= state.upperThreshold && !state.fanOn) {
    setFanState(true);
    console.log(`[AUTO] Blower NYALA: Suhu ${state.temperature}°C >= Ambang Atas ${state.upperThreshold}°C`);
    sendTelegramAlert(
      'fanOn',
      `🌀 <b>Blower Menyala (Otomatis)</b>\nSuhu greenhouse mencapai <b>${state.temperature}°C</b> (batas atas ${state.upperThreshold}°C).`
    );
  } else if (state.temperature <= state.lowerThreshold && state.fanOn) {
    setFanState(false);
    console.log(`[AUTO] Blower MATI: Suhu ${state.temperature}°C <= Ambang Bawah ${state.lowerThreshold}°C`);
  }
}

// ── Status untuk Pengunjung ─────────────────────────────────
// Dikirim juga ke layar tamu tanpa login: jangan masukkan data pengguna di sini
function getPublicState() {
  const today = ensureDailyEntry(db);
  const activeSecondsToday = today.blowerOnSeconds || 0;
  const estimatedKwhToday = Math.round(((activeSecondsToday / 3600) * BLOWER_TOTAL_KW) * 100) / 100;

  return {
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
      estimatedKwhToday,
    },
  };
}

// Status yang ditampilkan: alat yang sudah lama diam dianggap offline walau belum dicatat,
// dan sisa waktu timer dihitung sampai saat ini.
function publicStateView() {
  const view = getPublicState();
  if ((state.espOnline || state.sensorOk) && !espIsFresh()) {
    Object.assign(view, { espOnline: false, sensorOk: false, temperature: null, humidity: null, fanOn: false, timerRunning: false });
  } else if (state.timerRunning && state.mode === 'timer') {
    const real = Math.min(120, Math.max(0, (Date.now() - state.timerTickedAt) / 1000));
    view.timerRemainingSeconds = Math.max(0, Math.round(state.timerRemainingSeconds - real * state.timerSpeedMultiplier));
  }
  return view;
}

function executeCommand(action, payload, actorUser, clientIp = '127.0.0.1') {
  const role = actorUser?.role;
  const username = actorUser?.username || 'Sistem';

  if (action === 'set_mode') {
    if (!ROLES.includes(role)) {
      return { status: 403, error: 'Hanya Owner atau Pegawai yang dapat mengubah mode blower' };
    }
    const { mode } = payload;
    if (!['auto', 'manual', 'timer'].includes(mode)) {
      return { status: 400, error: 'Mode tidak valid' };
    }
    state.mode = mode;
    state.timerRunning = false;
    if (mode !== 'manual') setFanState(false);
    evaluateAutoBlower();
    syncDbFromState();
    appendAudit(db, username, 'BLOWER_MODE', `Mode blower diubah ke ${mode}`, clientIp);
    return { status: 200, body: { ok: true, mode: state.mode, fan: state.fanOn } };
  }

  if (action === 'toggle_fan') {
    if (!ROLES.includes(role)) {
      return { status: 403, error: 'Hanya Owner atau Pegawai yang dapat mengontrol blower' };
    }
    if (state.mode !== 'manual' || !state.espOnline) {
      return { status: 400, error: 'Blower hanya dapat diubah saat mode manual dan ESP online' };
    }
    setFanState(!state.fanOn);
    syncDbFromState();
    appendAudit(db, username, 'BLOWER_COMMAND', `Blower manual diubah ke ${state.fanOn ? 'ON' : 'OFF'}`, clientIp);
    if (state.fanOn) {
      sendTelegramAlert(
        'fanOn',
        `🌀 <b>Blower Menyala (Manual)</b>\nBlower dinyalakan secara manual oleh <b>${escapeHtml(actorUser.name)}</b>.`
      );
    }
    return { status: 200, body: { ok: true, fan: state.fanOn } };
  }

  if (action === 'set_timer_config') {
    if (!ROLES.includes(role)) {
      return { status: 403, error: 'Hanya Owner atau Pegawai yang dapat mengatur timer' };
    }
    const { timerType, timerOnHours, timerOffHours, timerSafety, timerSpeedMultiplier } = payload;
    if (timerType && ['once', 'cycle'].includes(timerType) && !state.timerRunning) {
      state.timerType = timerType;
    }
    if (typeof timerOnHours === 'number' && !state.timerRunning) {
      const clamped = Math.min(12, Math.max(0.5, Math.round(timerOnHours * 2) / 2));
      state.timerOnHours = clamped;
      state.timerTotalSeconds = Math.round(clamped * 3600);
      state.timerRemainingSeconds = state.timerTotalSeconds;
    }
    if (typeof timerOffHours === 'number' && !state.timerRunning) {
      state.timerOffHours = Math.min(24, Math.max(0.5, Math.round(timerOffHours * 2) / 2));
    }
    if (typeof timerSafety === 'boolean') {
      state.timerSafety = timerSafety;
    }
    if (timerSpeedMultiplier === 1 || timerSpeedMultiplier === 60) {
      state.timerSpeedMultiplier = timerSpeedMultiplier;
    }
    syncDbFromState();
    return { status: 200, body: { ok: true } };
  }

  if (action === 'start_timer') {
    if (!ROLES.includes(role)) {
      return { status: 403, error: 'Hanya Owner atau Pegawai yang dapat menjalankan timer' };
    }
    if (!state.espOnline) {
      return { status: 400, error: 'ESP32 offline, timer tidak dapat dijalankan' };
    }
    state.mode = 'timer';
    if (payload.timerType && ['once', 'cycle'].includes(payload.timerType)) {
      state.timerType = payload.timerType;
    }
    if (typeof payload.timerOnHours === 'number') {
      state.timerOnHours = Math.min(12, Math.max(0.5, Math.round(payload.timerOnHours * 2) / 2));
    }
    if (typeof payload.timerOffHours === 'number') {
      state.timerOffHours = Math.min(24, Math.max(0.5, Math.round(payload.timerOffHours * 2) / 2));
    }
    if (typeof payload.timerSafety === 'boolean') {
      state.timerSafety = payload.timerSafety;
    }
    const totalSec = Math.round(state.timerOnHours * 3600);
    state.timerRunning = true;
    state.timerTickedAt = Date.now();
    state.timerPhase = 'nyala';
    state.timerTotalSeconds = totalSec;
    state.timerRemainingSeconds = totalSec;
    setFanState(true);
    syncDbFromState();
    appendAudit(
      db,
      username,
      'BLOWER_TIMER_START',
      `Timer ${state.timerType} dimulai (${state.timerOnHours} jam nyala)`,
      clientIp
    );
    sendTelegramAlert(
      'fanOn',
      `⏱️ <b>Blower Menyala (Timer)</b>\nTimer ${state.timerType === 'once' ? 'Sekali' : 'Berulang'} dijalankan selama ${state.timerOnHours} jam oleh <b>${escapeHtml(actorUser.name)}</b>.`
    );
    return { status: 200, body: { ok: true, fan: state.fanOn, timerRunning: true } };
  }

  if (action === 'stop_timer') {
    if (!ROLES.includes(role)) {
      return { status: 403, error: 'Hanya Owner atau Pegawai yang dapat menghentikan timer' };
    }
    state.timerRunning = false;
    state.timerPhase = 'mati';
    setFanState(false);
    syncDbFromState();
    appendAudit(db, username, 'BLOWER_TIMER_STOP', 'Timer blower dihentikan oleh pengguna', clientIp);
    return { status: 200, body: { ok: true, fan: state.fanOn, timerRunning: false } };
  }

  if (action === 'save_settings') {
    if (role !== 'owner') {
      return { status: 403, error: 'Hanya Owner yang dapat mengubah ambang suhu otomatis' };
    }
    const { expectedVersion } = payload;
    const thresholds = parseThresholds(payload.upper, payload.lower);
    if (!thresholds) {
      return { status: 400, error: THRESHOLD_RULE };
    }
    const { upper, lower } = thresholds;
    if (expectedVersion !== undefined && expectedVersion !== state.settingsVersion) {
      return {
        status: 409,
        error: `Konflik pengaturan: Terakhir diubah oleh ${state.settingsUpdatedBy} (v${state.settingsVersion}). Nilai dimuat ulang.`,
      };
    }
    state.upperThreshold = upper;
    state.lowerThreshold = lower;
    state.settingsVersion += 1;
    state.settingsUpdatedBy = username;
    state.settingsUpdatedAt = new Date().toISOString();
    evaluateAutoBlower();
    syncDbFromState();
    appendAudit(
      db,
      username,
      'UPDATE_SETTINGS',
      `Ambang diubah: Nyala ${upper}°C, Mati ${lower}°C (v${state.settingsVersion})`,
      clientIp
    );
    return {
      status: 200,
      body: {
        ok: true,
        version: state.settingsVersion,
        upper: state.upperThreshold,
        lower: state.lowerThreshold,
        updatedBy: state.settingsUpdatedBy,
        updatedAt: state.settingsUpdatedAt,
      },
    };
  }

  return { status: 400, error: 'Action tidak dikenali' };
}

// ── Pemuatan & penyimpanan data per permintaan ──────────────
let storage = null;
let storageError = null;
const storageReady = createStorage(DB_PATH)
  .then((s) => {
    storage = s;
  })
  .catch((err) => {
    storageError = err;
    console.error('[Data]', logMessage(err));
  });

const chartCache = { at: 0, data: [] };
const withTimeout = (promise, ms) => Promise.race([promise, new Promise((resolve) => setTimeout(resolve, ms))]);

async function hydrate() {
  const core = await storage.loadCore();
  const fresh = hydrateDb(core);
  for (const key of Object.keys(db)) delete db[key];
  Object.assign(db, fresh);
  Object.assign(state, buildState(db));
  dirty = !core;
  pendingChartPoints = [];
  pendingTasks = [];
  if (!db.telegram) {
    db.telegram = loadTelegramConfig(); // sekali saja: dari file lama atau environment variable
    dirty = true;
  }
  telegramConfig = db.telegram;
}

async function persist() {
  const writes = [];
  const hadAudit = db.pendingAudit.length > 0;
  if (hadAudit) {
    writes.push(storage.pushAudit(db.pendingAudit));
    db.pendingAudit = [];
  }
  if (pendingChartPoints.length > 0) {
    const points = pendingChartPoints;
    writes.push(
      (async () => {
        for (const point of points) await storage.pushChart(point);
        if (chartCache.at > 0) chartCache.data = [...chartCache.data, ...points].slice(-CHART_MAX_POINTS);
      })()
    );
  }
  // Setiap tindakan yang dicatat di log audit mengubah data; jangan bergantung pada tiap handler untuk menandainya
  if (dirty || hadAudit) writes.push(storage.saveCore(coreOf(db)));
  await Promise.all(writes);
  await withTimeout(Promise.allSettled(pendingTasks), 6000);
}

function sendDataError(res, err) {
  console.error('[Data]', logMessage(err));
  res.status(503).json({ error: err.expose ? err.message : 'Data sedang tidak bisa dibuka. Coba lagi sebentar.' });
}

// write = true: antre dengan kunci penuh dan simpan perubahan sebelum membalas.
// write = false: hanya membaca, tidak menyimpan apa pun.
function guardData({ write }) {
  return async (_req, res, next) => {
    await storageReady;
    if (storageError) return sendDataError(res, storageError);

    let release;
    try {
      release = await storage.lock({ local: !write });
    } catch (err) {
      return sendDataError(res, err);
    }

    try {
      await hydrate();
      if (write) reconcileEsp();
    } catch (err) {
      await release();
      return sendDataError(res, err);
    }

    let finishing = null;
    const finish = (save) =>
      (finishing ??= (async () => {
        try {
          if (write && save) await persist();
          return null;
        } catch (err) {
          console.error('[Data] Gagal menyimpan:', logMessage(err));
          return err;
        } finally {
          await release();
        }
      })());

    // Balasan baru dikirim setelah data tersimpan; kalau gagal, pengguna diberi tahu
    const end = res.end.bind(res);
    res.end = (...args) => {
      finish(res.statusCode < 500).then((err) => {
        if (err) {
          res.statusCode = 500;
          res.removeHeader('Content-Length');
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          end(JSON.stringify({ error: 'Gagal menyimpan data. Coba lagi.' }));
        } else {
          end(...args);
        }
      });
      return res;
    };
    res.on('close', () => finish(false));
    next();
  };
}

// Dibaca terus-menerus oleh dashboard dan layar tamu
app.get('/api/state', guardData({ write: false }), (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(publicStateView());
});

app.get('/api/chart', async (_req, res) => {
  await storageReady;
  if (storageError) return sendDataError(res, storageError);
  if (Date.now() - chartCache.at > CHART_CACHE_MS) {
    chartCache.data = await storage.loadChart();
    chartCache.at = Date.now();
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({ chartHistory: chartCache.data });
});

app.use('/api', guardData({ write: true }));

// ── REST API: Auth, Users, Invites, Audit, Devices ──────────
const DUMMY_HASH = hashPassword(crypto.randomBytes(16).toString('hex'));

function rejectIfLocked(res, limits) {
  const minutes = lockedMinutes(db.failedLogins, limits);
  if (minutes === 0) return false;
  res.status(429).json({ error: `Terlalu banyak percobaan. Coba lagi dalam ${minutes} menit.` });
  return true;
}

app.post('/api/auth/login', (req, res) => {
  const { password, keepLoggedIn = true } = req.body || {};
  const username = cleanUsername(req.body?.username);
  if (!isValidUsername(username)) {
    return res.status(401).json({ error: 'Username atau sandi salah' });
  }
  const pass = String(password || '');
  const now = Date.now();
  const limits = loginLimits(username, req.ip);
  if (rejectIfLocked(res, limits)) return;

  const user = db.users.find((u) => u.username === username && u.isActive);
  // Sandi tetap dihitung walau akunnya tidak ada, supaya lama jawabannya tidak membocorkan daftar username
  const passwordOk = pass.length <= MAX_PASSWORD_LEN && verifyPassword(pass, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !passwordOk) {
    recordFailure(db.failedLogins, limits);
    scheduleSaveDb();
    return res.status(401).json({ error: 'Username atau sandi salah' });
  }

  clearFailures(db.failedLogins, limits);

  const days = keepLoggedIn ? 30 : 1;
  const token = 'sess_' + crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(now + days * 24 * 60 * 60 * 1000).toISOString();

  db.sessions[sha256(token)] = {
    userId: user.id,
    createdAt: new Date(now).toISOString(),
    expiresAt,
    userAgent: String(req.headers['user-agent'] || 'Unknown').slice(0, 200),
  };

  appendAudit(db, user.username, 'LOGIN', 'Berhasil login ke aplikasi web', req.ip);
  scheduleSaveDb();

  res.json({
    token,
    user: sanitizeUser(user),
    expiresAt,
  });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({
    token: req.auth.token,
    user: sanitizeUser(req.auth.user),
    expiresAt: req.auth.sess.expiresAt,
  });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  const { key, user } = req.auth;
  delete db.sessions[key];
  appendAudit(db, user.username, 'LOGOUT', 'Keluar dari sesi', req.ip);
  scheduleSaveDb();
  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const { currentPass, newPass } = req.body || {};
  const user = req.auth.user;

  if (!verifyPassword(String(currentPass || ''), user.passwordHash)) {
    return res.status(400).json({ error: 'Sandi sekarang salah' });
  }
  const nextPass = String(newPass || '');
  if (nextPass.length < MIN_PASSWORD_LEN || nextPass.length > MAX_PASSWORD_LEN) {
    return res.status(400).json({ error: `Sandi baru harus ${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter` });
  }

  user.passwordHash = hashPassword(nextPass);
  endSessions(user, req.auth.key);
  appendAudit(db, user.username, 'PASSWORD_CHANGE', 'Sandi akun berhasil diperbarui', req.ip);
  scheduleSaveDb();
  res.json({ ok: true, message: 'Sandi berhasil diubah.' });
});

app.post('/api/auth/change-username', requireAuth, (req, res) => {
  const { user } = req.auth;
  if (!verifyPassword(String(req.body?.password || ''), user.passwordHash)) {
    return res.status(400).json({ error: 'Sandi sekarang salah' });
  }
  const username = cleanUsername(req.body?.username);
  if (!isValidUsername(username)) {
    return res.status(400).json({ error: USERNAME_RULE });
  }
  // Username di undangan yang belum dipakai juga sudah dipesan
  const invited = Object.values(db.invites).some(
    (inv) => !inv.used && inv.username === username && Date.now() - inv.createdAt <= 48 * 60 * 60 * 1000
  );
  if (invited || db.users.some((u) => u !== user && u.username === username)) {
    return res.status(409).json({ error: 'Username sudah dipakai' });
  }

  const before = user.username;
  user.username = username;
  appendAudit(db, username, 'USERNAME_CHANGE', `Username diganti dari ${before} menjadi ${username}`, req.ip);
  scheduleSaveDb();
  res.json({ ok: true, user: sanitizeUser(user) });
});

// Foto disimpan bersama data akun, jadi harus kecil (browser mengecilkannya lebih dulu)
const PHOTO_RULE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const PHOTO_MAX_CHARS = 14_000;

app.post('/api/auth/photo', requireAuth, (req, res) => {
  const { user } = req.auth;
  const photo = req.body?.photo ?? null;
  if (photo === null) {
    delete user.photo;
  } else if (typeof photo === 'string' && photo.length <= PHOTO_MAX_CHARS && PHOTO_RULE.test(photo)) {
    user.photo = photo;
  } else {
    return res.status(400).json({ error: 'Foto tidak bisa dipakai. Pilih gambar JPG atau PNG lain.' });
  }
  appendAudit(db, user.username, 'PHOTO_CHANGE', photo ? 'Foto profil diganti' : 'Foto profil dihapus', req.ip);
  scheduleSaveDb();
  res.json({ ok: true, user: sanitizeUser(user) });
});

/** Mengeluarkan akun dari semua perangkat, kecuali sesi `keepKey`. Mengembalikan jumlahnya. */
function endSessions(user, keepKey = null) {
  const keys = Object.keys(db.sessions).filter((key) => key !== keepKey && db.sessions[key].userId === user.id);
  for (const key of keys) delete db.sessions[key];
  return keys.length;
}

function setPassword(user, plain) {
  user.passwordHash = hashPassword(plain);
  endSessions(user);
}

// Lupa sandi tanpa kode. Boleh dari laptop server, atau dari mana saja dengan menyebutkan
// RESET_KEY: kata sandi rahasia yang hanya diketahui pemilik proyek Vercel.
const RESET_KEY = (process.env.RESET_KEY || '').length >= 16 ? process.env.RESET_KEY : '';
if (process.env.RESET_KEY && !RESET_KEY) console.warn('[Auth] RESET_KEY diabaikan karena kurang dari 16 karakter');

app.get('/api/auth/reset-password', (req, res) => {
  res.json({ allowed: isServerComputer(req), needsKey: Boolean(RESET_KEY) });
});

app.post('/api/auth/reset-password', (req, res) => {
  if (!isServerComputer(req)) {
    if (!RESET_KEY) {
      return res.status(403).json({ error: 'Sandi hanya bisa diubah dari laptop server. Pegawai: minta owner membuat sandi sementara.' });
    }
    const limits = loginLimits('#kunci-reset', req.ip);
    if (rejectIfLocked(res, limits)) return;
    if (!secretsMatch(req.body?.resetKey, RESET_KEY)) {
      recordFailure(db.failedLogins, limits);
      scheduleSaveDb();
      return res.status(403).json({ error: 'Kunci reset salah' });
    }
    clearFailures(db.failedLogins, limits);
  }

  const nextPass = String(req.body?.newPass || '');
  if (nextPass.length < MIN_PASSWORD_LEN || nextPass.length > MAX_PASSWORD_LEN) {
    return res.status(400).json({ error: `Sandi baru harus ${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter` });
  }
  const username = cleanUsername(req.body?.username);
  const user = db.users.find((u) => u.username === username && u.isActive);
  if (!user) {
    return res.status(404).json({ error: 'Username tidak ditemukan atau akunnya nonaktif' });
  }
  setPassword(user, nextPass);
  appendAudit(db, user.username, 'PASSWORD_RESET', 'Sandi diganti lewat lupa sandi; semua sesi dikeluarkan', req.ip);
  res.json({ ok: true });
});

app.post('/api/auth/revoke-others', requireAuth, (req, res) => {
  const { key, user } = req.auth;
  const revokedCount = endSessions(user, key);
  appendAudit(db, user.username, 'REVOKE_SESSIONS', `Mencabut ${revokedCount} sesi di perangkat lain`, req.ip);
  scheduleSaveDb();
  res.json({ ok: true, revokedCount });
});

// Manajemen Pengguna (Owner)
app.get('/api/users', requireAuth, requireRole('owner'), (_req, res) => {
  res.json({ users: db.users.map(sanitizeUser) });
});

app.post('/api/users/invite', requireAuth, requireRole('owner'), (req, res) => {
  const { name, role } = req.body || {};
  const cleanName = String(name || '').trim().slice(0, 60);
  const username = cleanUsername(req.body?.username);

  if (!cleanName) {
    return res.status(400).json({ error: 'Nama pegawai wajib diisi' });
  }
  if (!isValidUsername(username)) {
    return res.status(400).json({ error: USERNAME_RULE });
  }
  if (!ROLES.includes(role)) {
    return res.status(400).json({ error: 'Peran tidak valid' });
  }
  if (db.users.some((u) => u.username === username)) {
    return res.status(409).json({ error: 'Username sudah dipakai' });
  }

  const token = 'inv_' + crypto.randomBytes(16).toString('hex');
  db.invites[token] = {
    token,
    name: cleanName,
    username,
    role,
    createdAt: Date.now(),
    used: false,
    createdBy: req.auth.user.username,
  };

  appendAudit(db, req.auth.user.username, 'INVITE_USER', `Undangan dibuat untuk ${username} sebagai ${role}`, req.ip);
  scheduleSaveDb();

  res.json({ ok: true, token, path: `/undangan/${token}` });
});

// Hanya token yang benar-benar dibuat owner; nama bawaan JavaScript seperti __proto__ bukan undangan
function findInvite(token) {
  return Object.hasOwn(db.invites, token) ? db.invites[token] : null;
}

app.get('/api/invites/:token', (req, res) => {
  const inv = findInvite(req.params.token);
  if (!inv) {
    return res.status(404).json({ error: 'Tautan undangan tidak ditemukan atau sudah tidak berlaku.' });
  }
  if (Date.now() - inv.createdAt > 48 * 60 * 60 * 1000) {
    return res.status(410).json({ error: 'Tautan undangan telah kedaluwarsa (masa berlaku 48 jam).' });
  }
  if (inv.used) {
    return res.status(409).json({ error: 'Tautan undangan ini sudah pernah digunakan.' });
  }
  res.json({
    name: inv.name,
    username: inv.username,
    role: inv.role,
    createdAt: inv.createdAt,
  });
});

app.post('/api/invites/:token/accept', (req, res) => {
  const inv = findInvite(req.params.token);
  if (!inv) {
    return res.status(404).json({ error: 'Tautan undangan tidak ditemukan.' });
  }
  if (Date.now() - inv.createdAt > 48 * 60 * 60 * 1000) {
    return res.status(410).json({ error: 'Tautan undangan telah kedaluwarsa (masa berlaku 48 jam).' });
  }
  if (inv.used) {
    return res.status(409).json({ error: 'Tautan undangan ini sudah pernah digunakan.' });
  }

  const pass = String(req.body?.password || '');
  if (pass.length < MIN_PASSWORD_LEN || pass.length > MAX_PASSWORD_LEN) {
    return res.status(400).json({ error: `Sandi harus memiliki panjang ${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter.` });
  }
  if (db.users.some((u) => u.username === inv.username)) {
    return res.status(409).json({ error: 'Username sudah dipakai. Minta owner membuat undangan baru.' });
  }

  const newUser = {
    id: `u-${Date.now()}`,
    name: inv.name,
    username: inv.username,
    role: inv.role,
    isActive: true,
    createdAt: new Date().toISOString(),
    passwordHash: hashPassword(pass),
  };
  db.users.push(newUser);
  inv.used = true;
  inv.usedAt = new Date().toISOString();

  appendAudit(db, inv.username, 'INVITE_ACCEPTED', `Akun dibuat via undangan dengan peran ${inv.role}`, req.ip);
  scheduleSaveDb();

  res.json({ ok: true, user: sanitizeUser(newUser) });
});

app.patch('/api/users/:id/toggle', requireAuth, requireRole('owner'), (req, res) => {
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
  }
  const activeOwners = db.users.filter((u) => u.role === 'owner' && u.isActive);
  if (target.role === 'owner' && target.isActive && activeOwners.length <= 1) {
    return res.status(400).json({ error: 'Owner terakhir tidak bisa dinonaktifkan' });
  }
  target.isActive = !target.isActive;
  if (!target.isActive) {
    endSessions(target);
  }
  appendAudit(db, req.auth.user.username, target.isActive ? 'ENABLE_USER' : 'DISABLE_USER', `Status ${target.username} diubah`, req.ip);
  scheduleSaveDb();
  res.json({ users: db.users.map(sanitizeUser) });
});

// Pegawai lupa sandi: owner membuatkan sandi sementara, hanya tampil sekali.
app.post('/api/users/:id/reset-password', requireAuth, requireRole('owner'), (req, res) => {
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
  }
  if (target.role === 'owner') {
    return res.status(403).json({ error: 'Sandi owner hanya bisa diganti dari akunnya sendiri atau dari laptop server' });
  }
  const password = generateTempPassword();
  setPassword(target, password);
  appendAudit(db, req.auth.user.username, 'PASSWORD_RESET', `Sandi sementara dibuat untuk ${target.username}`, req.ip);
  res.json({ password });
});

app.patch('/api/users/:id/role', requireAuth, requireRole('owner'), (req, res) => {
  const target = db.users.find((u) => u.id === req.params.id);
  const { role } = req.body || {};
  if (!target) {
    return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
  }
  if (!ROLES.includes(role)) {
    return res.status(400).json({ error: 'Peran tidak valid' });
  }
  if (target.role === 'owner' && role !== 'owner') {
    const owners = db.users.filter((u) => u.role === 'owner' && u.isActive);
    if (owners.length <= 1) {
      return res.status(400).json({ error: 'Owner terakhir tidak bisa diturunkan perannya' });
    }
  }
  target.role = role;
  appendAudit(db, req.auth.user.username, 'CHANGE_ROLE', `Peran ${target.username} diubah ke ${role}`, req.ip);
  scheduleSaveDb();
  res.json({ users: db.users.map(sanitizeUser) });
});

// Audit Log & Devices (Owner)
app.get('/api/audit', requireAuth, requireRole('owner'), async (_req, res) => {
  res.json({ logs: [...db.pendingAudit, ...(await storage.loadAudit())] });
});

app.get('/api/devices', requireAuth, requireRole('owner'), (_req, res) => {
  res.json({
    device: {
      ...db.device,
      requireDeviceKey: deviceKeyRequired(),
      espOnline: state.espOnline,
      sensorOk: state.sensorOk,
      lastSeen: state.lastDataTimestamp ? new Date(state.lastDataTimestamp).toISOString() : db.device.lastSeen,
    },
  });
});

app.post('/api/devices/rotate-key', requireAuth, requireRole('owner'), (req, res) => {
  db.device.deviceKey = 'sec_esp32_' + crypto.randomBytes(16).toString('hex');
  appendAudit(db, req.auth.user.username, 'ROTATE_DEVICE_KEY', 'Kunci rahasia ESP32 diputar', req.ip);
  scheduleSaveDb();
  res.json({ ok: true, deviceKey: db.device.deviceKey });
});

app.patch('/api/devices/security', requireAuth, requireRole('owner'), (req, res) => {
  const { requireDeviceKey } = req.body || {};
  if (process.env.VERCEL && !requireDeviceKey) {
    return res.status(400).json({ error: 'Di internet, kunci perangkat selalu wajib' });
  }
  db.device.requireDeviceKey = Boolean(requireDeviceKey);
  appendAudit(
    db,
    req.auth.user.username,
    'DEVICE_SECURITY_UPDATE',
    `Validasi x-device-key ESP32 diubah ke ${db.device.requireDeviceKey ? 'WAJIB' : 'OPSIONAL'}`,
    req.ip
  );
  scheduleSaveDb();
  res.json({ ok: true, requireDeviceKey: db.device.requireDeviceKey });
});

// ── REST API: ESP32 Telemetry & Heartbeat ───────────────────

// Di internet kunci selalu wajib, apa pun pengaturan yang tersimpan
function deviceKeyRequired() {
  return Boolean(process.env.VERCEL) || Boolean(db.device.requireDeviceKey);
}

function checkDeviceKeyIfRequired(req, res) {
  if (!deviceKeyRequired()) return true;
  if (!secretsMatch(req.headers['x-device-key'], db.device.deviceKey)) {
    res.status(401).json({ error: 'Header x-device-key tidak valid atau tidak disertakan' });
    return false;
  }
  return true;
}

function handleSensorError(res) {
  state.espOnline = true;
  state.sensorOk = false;
  state.temperature = null;
  state.humidity = null;
  state.lastDataTimestamp = Date.now();
  db.device.lastSeen = new Date().toISOString();
  syncDbFromState();
  sendTelegramAlert(
    'sensorOff',
    '⚠️ <b>Sensor Suhu Tidak Terbaca</b>\nESP32 terhubung, namun pembacaan sensor gagal.'
  );
  return res.json({
    ok: true,
    status: 'sensor_error_received',
    fan: state.fanOn,
    mode: state.mode,
  });
}

app.post('/api/telemetry', (req, res) => {
  if (!checkDeviceKeyIfRequired(req, res)) return;
  tickTimer();

  const body = req.body || {};
  const rawT = body.t ?? body.temperature ?? body.temp;
  const rawH = body.h ?? body.humidity ?? body.hum;

  if (body.sensorOk === false || rawT === null || rawH === null) {
    return handleSensorError(res);
  }

  const t = typeof rawT === 'string' ? parseFloat(rawT) : rawT;
  const h = typeof rawH === 'string' ? parseFloat(rawH) : rawH;

  if (typeof t !== 'number' || isNaN(t) || typeof h !== 'number' || isNaN(h)) {
    return res.status(400).json({
      error: 'Data suhu dan kelembapan harus berupa angka. Contoh: { "t": 28.5, "h": 65 }',
    });
  }

  if (t < -20 || t > 70 || h < 0 || h > 100) {
    return res.status(400).json({ error: 'Nilai di luar rentang wajar (t: -20..70, h: 0..100)' });
  }

  const filter = createReadingFilter(db.live.badReadings || 0);
  const reading = filter(t, h);
  db.live.badReadings = filter.badCount();
  scheduleSaveDb();
  if (reading !== 'ok') {
    console.warn(`[ESP32] Salah baca diabaikan -> Suhu: ${t}°C, Kelembapan: ${h}%`);
    if (reading === 'failed') return handleSensorError(res);
    if (state.espOnline) {
      state.lastDataTimestamp = Date.now();
      syncDbFromState();
    }
    // Tetap 200 agar ESP32 tidak mengira server terputus
    return res.json({
      ok: true,
      status: 'reading_ignored',
      fan: state.fanOn,
      mode: state.mode,
      upperThreshold: state.upperThreshold,
      lowerThreshold: state.lowerThreshold,
    });
  }

  const wasOffline = !state.espOnline;
  const prevSeenAt = state.lastDataTimestamp;
  state.temperature = Math.round(t * 10) / 10;
  state.humidity = Math.round(h * 10) / 10;
  state.sensorOk = true;
  state.espOnline = true;
  state.lastDataTimestamp = Date.now();
  db.device.lastSeen = new Date().toISOString();

  // Agregasi data harian riil
  const today = ensureDailyEntry(db);
  // Lama blower menyala dihitung dari selang antar data (maksimal 30 detik per data)
  if (!wasOffline && state.fanOn && prevSeenAt) {
    today.blowerOnSeconds += Math.round(Math.min(30, (state.lastDataTimestamp - prevSeenAt) / 1000));
  }
  today.sumTemp += state.temperature;
  today.sumHum += state.humidity;
  today.count += 1;
  today.maxTemp = today.maxTemp === null ? state.temperature : Math.max(today.maxTemp, state.temperature);
  today.minTemp = today.minTemp === null ? state.temperature : Math.min(today.minTemp, state.temperature);
  if (state.temperature > state.upperThreshold && Date.now() - (today.lastSpikeTs || 0) >= 5 * 60 * 1000) {
    today.heatSpikes += 1;
    today.lastSpikeTs = Date.now();
  }

  if (wasOffline) {
    sendTelegramAlert(
      'espOffline',
      `🟢 <b>Alat Utama Aktif</b>\nESP32 terhubung ke server.\nSuhu: <b>${state.temperature}°C</b> | Kelembapan: <b>${state.humidity}%</b>`
    );
  }

  evaluateAutoBlower();

  if (state.temperature >= state.upperThreshold) {
    sendTelegramAlert(
      'tempHigh',
      `🔥 <b>Peringatan Suhu Tinggi</b>\nSuhu greenhouse: <b>${state.temperature}°C</b> | Kelembapan: <b>${state.humidity}%</b>\nMelewati ambang batas ${state.upperThreshold}°C.`
    );
  }

  // Satu titik grafik per menit; titik disimpan di akhir permintaan
  const ts = state.lastDataTimestamp;
  const minute = Math.floor(ts / 60_000);
  if (db.live.lastChartMinute !== minute) {
    db.live.lastChartMinute = minute;
    pendingChartPoints.push({ ts, t: state.temperature, h: state.humidity, label: clockLabel(new Date(ts)) });
  }

  syncDbFromState();

  res.json({
    ok: true,
    fan: state.fanOn,
    mode: state.mode,
    upperThreshold: state.upperThreshold,
    lowerThreshold: state.lowerThreshold,
  });

  console.log(`[ESP32] Diterima -> Suhu: ${state.temperature}°C, Kelembapan: ${state.humidity}%, Blower: ${state.fanOn ? 'ON' : 'OFF'}`);
});

app.post('/api/heartbeat', (req, res) => {
  if (!checkDeviceKeyIfRequired(req, res)) return;
  tickTimer();

  const wasOffline = !state.espOnline;
  state.espOnline = true;
  state.lastDataTimestamp = Date.now();
  db.device.lastSeen = new Date().toISOString();
  syncDbFromState();

  if (wasOffline) {
    console.log('[ESP32] Online kembali melalui heartbeat');
  }

  res.json({
    ok: true,
    fan: state.fanOn,
    mode: state.mode,
    upperThreshold: state.upperThreshold,
    lowerThreshold: state.lowerThreshold,
  });
});

app.get('/api/settings', requireAuth, (_req, res) => {
  res.json({
    version: state.settingsVersion,
    upperThreshold: state.upperThreshold,
    lowerThreshold: state.lowerThreshold,
    updatedBy: state.settingsUpdatedBy,
    updatedAt: state.settingsUpdatedAt,
  });
});

app.post('/api/command', requireAuth, (req, res) => {
  const body = req.body || {};
  const result = executeCommand(body.action, body, req.auth.user, req.ip);
  if (result.status !== 200) {
    return res.status(result.status).json({ error: result.error });
  }
  res.json(result.body);
});

// ── Laporan Rekapitulasi Suhu Bulanan & Tahunan ─────────────
function readReportQuery(query) {
  const now = zonedParts();
  return {
    year: parseInt(query.year, 10) || now.year,
    month: parseInt(query.month, 10) || now.month,
    source: query.source === 'estimate' ? 'estimate' : 'sensor',
  };
}

app.get('/api/reports/daily', requireAuth, (req, res) => {
  const { year, month, source } = readReportQuery(req.query);
  res.json(dailyReport(db.dailyTelemetry, year, month, source));
});

app.get('/api/reports/monthly', requireAuth, (req, res) => {
  const { year, source } = readReportQuery(req.query);
  res.json(monthlyReport(db.dailyTelemetry, year, source));
});

app.get('/api/reports/export', requireAuth, (req, res) => {
  const { year, month, source } = readReportQuery(req.query);
  const { filename, content } =
    req.query.mode === 'daily'
      ? dailyCsv(dailyReport(db.dailyTelemetry, year, month, source))
      : monthlyCsv(monthlyReport(db.dailyTelemetry, year, source), parseInt(req.query.month, 10) || null);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(content);
});

// ── Endpoint Konfigurasi & Tes Telegram Bot (Owner) ─────────
function maskToken(token) {
  if (!token || token.length < 12) return token ? '••••••' : '';
  return `${token.slice(0, 6)}••••••${token.slice(-4)}`;
}

function getTelegramPublicState() {
  const recipients = normalizeRecipients(telegramConfig.recipients, telegramConfig.chatId);
  return {
    configured: Boolean(telegramConfig.botToken && recipients.length > 0),
    hasToken: Boolean(telegramConfig.botToken),
    maskedToken: maskToken(telegramConfig.botToken),
    botUsername: telegramConfig.botUsername || '',
    botName: telegramConfig.botName || '',
    chatId: recipients[0]?.chatId || '',
    recipients,
    enabled: telegramConfig.enabled,
    preferences: telegramConfig.preferences,
  };
}

app.get('/api/telegram', requireAuth, requireRole('owner'), (_req, res) => {
  res.json(getTelegramPublicState());
});

app.post('/api/telegram', requireAuth, requireRole('owner'), async (req, res) => {
  const { botToken, chatId, recipients, enabled, preferences } = req.body || {};
  const hasNewToken = typeof botToken === 'string' && botToken.trim() !== '';
  const nextToken = hasNewToken ? botToken.trim() : telegramConfig.botToken;

  let nextBotUsername = telegramConfig.botUsername || '';
  let nextBotName = telegramConfig.botName || '';

  if (hasNewToken || (nextToken && !nextBotUsername)) {
    const check = await verifyTelegramBotToken(nextToken);
    if (!check.ok) {
      return res.status(400).json({
        ok: false,
        error: check.error,
      });
    }
    nextBotUsername = check.username;
    nextBotName = check.firstName;
  }

  let nextRecipients = normalizeRecipients(telegramConfig.recipients, telegramConfig.chatId);
  if (Array.isArray(recipients)) {
    nextRecipients = normalizeRecipients(recipients);
  } else if (typeof chatId === 'string' && chatId.trim() !== '') {
    nextRecipients = normalizeRecipients([...nextRecipients, ...chatId.split(',').map((s) => s.trim()).filter(Boolean)]);
  }

  telegramConfig = {
    botToken: nextToken,
    botUsername: nextBotUsername,
    botName: nextBotName,
    recipients: nextRecipients,
    enabled: typeof enabled === 'boolean' ? enabled : telegramConfig.enabled,
    preferences: Object.fromEntries(
      Object.entries({ ...DEFAULT_TELEGRAM_CONFIG.preferences, ...telegramConfig.preferences }).map(([key, value]) => [
        key,
        typeof preferences?.[key] === 'boolean' ? preferences[key] : value,
      ])
    ),
  };
  saveTelegramConfig(telegramConfig);
  appendAudit(db, req.auth.user.username, 'TELEGRAM_CONFIG', 'Konfigurasi Bot Telegram diperbarui', req.ip);

  res.json({
    ok: true,
    ...getTelegramPublicState(),
  });
});

app.get('/api/telegram/verify', requireAuth, requireRole('owner'), async (_req, res) => {
  if (!telegramConfig.botToken) {
    return res.json({ ok: false, configured: false, error: 'Bot Token belum diisi.' });
  }
  const check = await verifyTelegramBotToken(telegramConfig.botToken);
  if (!check.ok) {
    return res.json({ ok: false, configured: true, error: check.error });
  }
  telegramConfig.botUsername = check.username;
  telegramConfig.botName = check.firstName;
  saveTelegramConfig(telegramConfig);
  res.json({ ok: true, configured: true, username: check.username, firstName: check.firstName });
});

app.post('/api/telegram/test', requireAuth, requireRole('owner'), async (_req, res) => {
  const result = await sendTelegramMessage(
    '🌿 <b>Tes Notifikasi Anggrek Astuti</b>\nKoneksi Bot Telegram ke server greenhouse berhasil!',
    process.env.VERCEL ? TELEGRAM_TIMEOUT_MS : 15_000
  );
  if (!result.ok) {
    return res.status(400).json({ ok: false, error: result.error });
  }
  const msg =
    result.failed && result.failed.length > 0
      ? `Pesan tes terkirim ke ${result.sentCount}/${result.total} akun. Gagal pada: ${result.failed.map((f) => `${f.chatId} (${f.error})`).join(', ')}`
      : `Pesan tes berhasil dikirim ke semua (${result.sentCount}) akun Telegram!`;
  res.json({ ok: true, message: msg, sentCount: result.sentCount, total: result.total, failed: result.failed });
});

// Dipanggil terjadwal oleh Vercel (lihat vercel.json) agar alat yang offline tetap dilaporkan
// walau tidak ada yang membuka dashboard.
app.get('/api/cron/check-esp', (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || !secretsMatch(req.headers.authorization, `Bearer ${secret}`)) {
    return res.status(401).json({ error: 'Tidak diizinkan' });
  }
  res.json({ ok: true, espOnline: state.espOnline });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Alamat tidak ditemukan' });
});

// ── Serve Static Production Build (jika dist/ tersedia) ─────
if (fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  app.use(express.static(DIST_DIR));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/ws')) {
      return next();
    }
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Rincian kesalahan hanya untuk log server, bukan untuk pengunjung
app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error('[Server]', logMessage(err));
  res.status(status).json({ error: status === 500 ? 'Terjadi kesalahan di server' : 'Permintaan tidak valid' });
});

// ── Jalankan Server ─────────────────────────────────────────
// Di Vercel, aplikasi ini dijalankan lewat api/index.js dan tidak perlu mendengarkan port
if (!process.env.VERCEL) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n======================================================`);
    console.log(`🌿 Anggrek Astuti Backend Server Siap`);
    console.log(`   Port Server : ${PORT}`);
    console.log(`   REST API    : http://localhost:${PORT}/api/state`);
    console.log(`   Endpoint ESP32: POST http://<IP_KOMPUTER>:${PORT}/api/telemetry`);
    console.log(`   Format Body : { "t": 28.5, "h": 65.0 }`);
    console.log(`======================================================\n`);
  });
}

export default app;
