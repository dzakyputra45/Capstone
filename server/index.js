// ============================================================
// Anggrek Astuti – Backend Server
// REST API + WebSocket untuk ESP32 Sensor, Blower Control & Auth
// ============================================================

import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  loadDb,
  scheduleSaveDb,
  ensureDailyEntry,
  appendAudit,
  hashPassword,
  verifyPassword,
  sanitizeUser,
  MIN_PASSWORD_LEN,
  MAX_PASSWORD_LEN,
  BLOWER_TOTAL_KW,
} from './store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TELEGRAM_CONFIG_PATH = path.join(__dirname, 'telegram-config.json');
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// ── Persistent Store & In-Memory Live Telemetry ─────────────
const db = loadDb();

const state = {
  temperature: null,
  humidity: null,
  sensorOk: false,
  espOnline: false,
  lastDataTimestamp: null,

  // Blower & Timer (persisted config, safe OFF on boot)
  fanOn: false,
  mode: db.blower.mode || 'auto',
  timerType: db.blower.timerType || 'once',
  timerOnHours: db.blower.timerOnHours || 1,
  timerOffHours: db.blower.timerOffHours || 2,
  timerSafety: db.blower.timerSafety !== false,
  timerRunning: false,
  timerPhase: 'nyala',
  timerRemainingSeconds: (db.blower.timerOnHours || 1) * 3600,
  timerTotalSeconds: (db.blower.timerOnHours || 1) * 3600,
  timerSpeedMultiplier: db.blower.timerSpeedMultiplier === 60 ? 60 : 1,

  // Thresholds (persisted)
  upperThreshold: db.settings.upperThreshold ?? 30,
  lowerThreshold: db.settings.lowerThreshold ?? 25,
  settingsVersion: db.settings.settingsVersion ?? 1,
  settingsUpdatedBy: db.settings.settingsUpdatedBy || 'Sistem',
  settingsUpdatedAt: db.settings.settingsUpdatedAt || new Date().toISOString(),

  // Riwayat grafik (persisted hingga 24 jam = 1440 titik 1-menit)
  chartHistory: Array.isArray(db.chartHistory) ? db.chartHistory : [],
};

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
  };
  db.chartHistory = state.chartHistory;
  scheduleSaveDb(db);
}

function setFanState(nextFanOn) {
  const prev = state.fanOn;
  state.fanOn = Boolean(nextFanOn);
  if (!prev && state.fanOn) {
    const today = ensureDailyEntry(db);
    today.blowerCycles += 1;
    scheduleSaveDb(db);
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
    list.push({ chatId: cleanId, label: String(label || '').trim() });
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

function saveTelegramConfig(cfg) {
  try {
    const toSave = {
      botToken: cfg.botToken,
      botUsername: cfg.botUsername || '',
      botName: cfg.botName || '',
      recipients: normalizeRecipients(cfg.recipients),
      enabled: Boolean(cfg.enabled),
      preferences: cfg.preferences,
    };
    fs.writeFileSync(TELEGRAM_CONFIG_PATH, JSON.stringify(toSave, null, 2), 'utf-8');
  } catch (err) {
    console.error('[Telegram] Gagal menyimpan telegram-config.json:', err.message);
  }
}

let telegramConfig = loadTelegramConfig();
const telegramCooldowns = { tempHigh: 0, sensorOff: 0 };
const TELEGRAM_ALERT_COOLDOWN_MS = 5 * 60 * 1000;

async function verifyTelegramBotToken(botToken) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
    const data = await res.json();
    if (!res.ok || !data.ok || !data.result) {
      return { ok: false, error: data.description || `Token ditolak Telegram (HTTP ${res.status})` };
    }
    return {
      ok: true,
      username: data.result.username || '',
      firstName: data.result.first_name || '',
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal menghubungi server Telegram' };
  }
}

async function sendTelegramToChat(botToken, chatId, text) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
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
    return { ok: false, chatId, error: err.message || 'Gagal menghubungi API Telegram' };
  }
}

async function sendTelegramMessage(text) {
  const recipients = normalizeRecipients(telegramConfig.recipients, telegramConfig.chatId);
  if (!telegramConfig.botToken || recipients.length === 0) {
    return { ok: false, error: 'Bot Token atau akun Telegram tujuan belum diisi.', sentCount: 0, total: 0, failed: [] };
  }

  const results = await Promise.all(
    recipients.map((r) => sendTelegramToChat(telegramConfig.botToken, r.chatId, text))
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
    if (now - telegramCooldowns[type] < TELEGRAM_ALERT_COOLDOWN_MS) return;
    telegramCooldowns[type] = now;
  }

  sendTelegramMessage(text).then((r) => {
    if (!r.ok) {
      console.warn(`[Telegram] Gagal kirim (${type}): ${r.error}`);
    } else if (r.failed && r.failed.length > 0) {
      console.warn(
        `[Telegram] Notifikasi (${type}) terkirim ke ${r.sentCount}/${r.total} akun. Gagal: ${r.failed.map((f) => `${f.chatId} (${f.error})`).join(', ')}`
      );
    } else {
      console.log(`[Telegram] Notifikasi (${type}) terkirim ke ${r.sentCount} akun.`);
    }
  });
}

// ── Auth & RBAC Helpers ─────────────────────────────────────
function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (typeof req.query?.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return '';
}

function resolveSession(token) {
  if (!token) return null;
  const sess = db.sessions[token];
  if (!sess) return null;
  if (new Date(sess.expiresAt).getTime() < Date.now()) {
    delete db.sessions[token];
    scheduleSaveDb(db);
    return null;
  }
  const user = db.users.find((u) => u.id === sess.userId || u.email === sess.email);
  if (!user || !user.isActive) {
    delete db.sessions[token];
    scheduleSaveDb(db);
    return null;
  }
  return { token, sess, user };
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

// ── ESP32 Timeout & Auto/Timer Logic ────────────────────────
const ESP_TIMEOUT_MS = 25_000;
let espTimeoutTimer = null;

function markEspOffline() {
  if (state.espOnline || state.sensorOk) {
    state.espOnline = false;
    state.sensorOk = false;
    state.temperature = null;
    state.humidity = null;
    setFanState(false);
    state.timerRunning = false;
    syncDbFromState();
    broadcastState();
    console.log('[ESP32] Timeout: Status diubah ke OFFLINE & data sensor dikosongkan.');
    sendTelegramAlert(
      'espOffline',
      '🔴 <b>Alat Utama Terputus</b>\nESP32 greenhouse offline atau tidak mengirim data selama 25 detik.'
    );
  }
}

function resetEspTimeout() {
  if (espTimeoutTimer) clearTimeout(espTimeoutTimer);
  espTimeoutTimer = setTimeout(markEspOffline, ESP_TIMEOUT_MS);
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

// Tick server-side setiap 1 detik: timer mode & statistik runtime blower
setInterval(() => {
  let shouldBroadcast = false;

  if (state.espOnline && state.fanOn) {
    const today = ensureDailyEntry(db);
    today.blowerOnSeconds += 1;
    if (today.blowerOnSeconds % 15 === 0) {
      scheduleSaveDb(db);
    }
  }

  if (state.timerRunning && state.mode === 'timer' && state.espOnline) {
    const step = 1 * state.timerSpeedMultiplier;
    const nextRemaining = state.timerRemainingSeconds - step;
    const safetyTriggered =
      state.timerSafety &&
      state.sensorOk &&
      state.temperature !== null &&
      state.temperature >= state.upperThreshold + 2;

    if (nextRemaining <= 0) {
      if (state.timerType === 'once') {
        state.timerRunning = false;
        state.timerPhase = 'mati';
        state.timerRemainingSeconds = 0;
        setFanState(false);
        syncDbFromState();
      } else if (state.timerPhase === 'nyala') {
        const offSec = Math.round(state.timerOffHours * 3600);
        state.timerPhase = 'mati';
        state.timerRemainingSeconds = offSec;
        state.timerTotalSeconds = offSec;
        setFanState(safetyTriggered);
        syncDbFromState();
      } else {
        const onSec = Math.round(state.timerOnHours * 3600);
        state.timerPhase = 'nyala';
        state.timerRemainingSeconds = onSec;
        state.timerTotalSeconds = onSec;
        setFanState(true);
        syncDbFromState();
      }
    } else {
      state.timerRemainingSeconds = nextRemaining;
      setFanState(state.timerPhase === 'nyala' || safetyTriggered);
    }
    shouldBroadcast = true;
  }

  if (shouldBroadcast) {
    broadcastState();
  }
}, 1000);

// ── WebSocket Server ────────────────────────────────────────
const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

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
    settingsUpdatedBy: state.settingsUpdatedBy,
    settingsUpdatedAt: state.settingsUpdatedAt,
    lastDataTimestamp: state.lastDataTimestamp,
    chartHistory: state.chartHistory,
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

function broadcastState() {
  const payload = JSON.stringify({ type: 'state', data: getPublicState() });
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}

wss.on('connection', (ws, req) => {
  try {
    const reqUrl = new URL(req.url || '/ws', 'http://localhost');
    const token = reqUrl.searchParams.get('token') || '';
    const resolved = resolveSession(token);
    ws.auth = resolved;
  } catch {
    ws.auth = null;
  }

  console.log(`[WS] Web client terhubung (${ws.auth ? ws.auth.user.email : 'anon'})`);
  ws.send(JSON.stringify({ type: 'state', data: getPublicState() }));

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      handleWsMessage(ws, msg);
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'Format pesan JSON tidak valid' }));
    }
  });

  ws.on('close', () => {
    console.log('[WS] Web client terputus');
  });
});

function executeCommand(action, payload, actorUser, clientIp = '127.0.0.1') {
  const role = actorUser?.role;
  const email = actorUser?.email || 'Sistem';

  if (action === 'set_mode') {
    if (!['owner', 'operator'].includes(role)) {
      return { status: 403, error: 'Hanya Owner atau Operator yang dapat mengubah mode blower' };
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
    appendAudit(db, email, 'BLOWER_MODE', `Mode blower diubah ke ${mode}`, clientIp);
    broadcastState();
    return { status: 200, body: { ok: true, mode: state.mode, fan: state.fanOn } };
  }

  if (action === 'toggle_fan') {
    if (!['owner', 'operator'].includes(role)) {
      return { status: 403, error: 'Hanya Owner atau Operator yang dapat mengontrol blower' };
    }
    if (state.mode !== 'manual' || !state.espOnline) {
      return { status: 400, error: 'Blower hanya dapat diubah saat mode manual dan ESP online' };
    }
    setFanState(!state.fanOn);
    syncDbFromState();
    appendAudit(db, email, 'BLOWER_COMMAND', `Blower manual diubah ke ${state.fanOn ? 'ON' : 'OFF'}`, clientIp);
    broadcastState();
    if (state.fanOn) {
      sendTelegramAlert(
        'fanOn',
        `🌀 <b>Blower Menyala (Manual)</b>\nBlower dinyalakan secara manual oleh <b>${actorUser.name}</b>.`
      );
    }
    return { status: 200, body: { ok: true, fan: state.fanOn } };
  }

  if (action === 'set_timer_config') {
    if (!['owner', 'operator'].includes(role)) {
      return { status: 403, error: 'Hanya Owner atau Operator yang dapat mengatur timer' };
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
    broadcastState();
    return { status: 200, body: { ok: true } };
  }

  if (action === 'start_timer') {
    if (!['owner', 'operator'].includes(role)) {
      return { status: 403, error: 'Hanya Owner atau Operator yang dapat menjalankan timer' };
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
    state.timerPhase = 'nyala';
    state.timerTotalSeconds = totalSec;
    state.timerRemainingSeconds = totalSec;
    setFanState(true);
    syncDbFromState();
    appendAudit(
      db,
      email,
      'BLOWER_TIMER_START',
      `Timer ${state.timerType} dimulai (${state.timerOnHours} jam nyala)`,
      clientIp
    );
    broadcastState();
    sendTelegramAlert(
      'fanOn',
      `⏱️ <b>Blower Menyala (Timer)</b>\nTimer ${state.timerType === 'once' ? 'Sekali' : 'Berulang'} dijalankan selama ${state.timerOnHours} jam oleh <b>${actorUser.name}</b>.`
    );
    return { status: 200, body: { ok: true, fan: state.fanOn, timerRunning: true } };
  }

  if (action === 'stop_timer') {
    if (!['owner', 'operator'].includes(role)) {
      return { status: 403, error: 'Hanya Owner atau Operator yang dapat menghentikan timer' };
    }
    state.timerRunning = false;
    state.timerPhase = 'mati';
    setFanState(false);
    syncDbFromState();
    appendAudit(db, email, 'BLOWER_TIMER_STOP', 'Timer blower dihentikan oleh pengguna', clientIp);
    broadcastState();
    return { status: 200, body: { ok: true, fan: state.fanOn, timerRunning: false } };
  }

  if (action === 'save_settings') {
    if (role !== 'owner') {
      return { status: 403, error: 'Hanya Owner yang dapat mengubah ambang suhu otomatis' };
    }
    const { upper, lower, expectedVersion } = payload;
    if (typeof upper !== 'number' || typeof lower !== 'number' || upper - lower < 3 || upper > 40 || lower < 15) {
      return { status: 400, error: 'Selisih suhu ambang minimal 3°C (rentang 15–40°C)' };
    }
    if (expectedVersion !== undefined && expectedVersion !== state.settingsVersion) {
      return {
        status: 409,
        error: `Konflik pengaturan: Terakhir diubah oleh ${state.settingsUpdatedBy} (v${state.settingsVersion}). Nilai dimuat ulang.`,
      };
    }
    state.upperThreshold = upper;
    state.lowerThreshold = lower;
    state.settingsVersion += 1;
    state.settingsUpdatedBy = email;
    state.settingsUpdatedAt = new Date().toISOString();
    evaluateAutoBlower();
    syncDbFromState();
    appendAudit(
      db,
      email,
      'UPDATE_SETTINGS',
      `Ambang diubah: Nyala ${upper}°C, Mati ${lower}°C (v${state.settingsVersion})`,
      clientIp
    );
    broadcastState();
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

  if (action === 'reset_sensor') {
    if (role !== 'owner') {
      return { status: 403, error: 'Hanya Owner yang dapat mereset status sensor' };
    }
    state.temperature = null;
    state.humidity = null;
    state.sensorOk = false;
    state.espOnline = false;
    setFanState(false);
    state.timerRunning = false;
    syncDbFromState();
    appendAudit(db, email, 'RESET_SENSOR', 'Status sensor dikosongkan (simulasi offline)', clientIp);
    broadcastState();
    return { status: 200, body: { ok: true, message: 'Sensor dikosongkan (offline)' } };
  }

  return { status: 400, error: 'Action tidak dikenali' };
}

function handleWsMessage(ws, msg) {
  if (msg.type === 'get_state') {
    ws.send(JSON.stringify({ type: 'state', data: getPublicState() }));
    return;
  }

  if (msg.type === 'auth' && typeof msg.token === 'string') {
    ws.auth = resolveSession(msg.token);
    ws.send(JSON.stringify({ type: 'ack', action: 'auth', ok: Boolean(ws.auth) }));
    return;
  }

  if (!ws.auth) {
    ws.send(JSON.stringify({ type: 'error', message: 'Sesi tidak valid. Autentikasi WebSocket diperlukan.' }));
    return;
  }

  if (['set_mode', 'toggle_fan', 'save_settings', 'start_timer', 'stop_timer', 'set_timer_config'].includes(msg.type)) {
    const result = executeCommand(msg.type, msg, ws.auth.user, 'WebSocket');
    if (result.status !== 200) {
      ws.send(JSON.stringify({ type: 'error', message: result.error }));
    } else {
      ws.send(JSON.stringify({ type: 'ack', action: msg.type, ...result.body }));
    }
    return;
  }

  ws.send(JSON.stringify({ type: 'error', message: `Tipe pesan tidak dikenali: ${msg.type}` }));
}

// ── REST API: Auth, Users, Invites, Audit, Devices ──────────

app.post('/api/auth/login', (req, res) => {
  const { email, password, keepLoggedIn = true } = req.body || {};
  const normalized = String(email || '').toLowerCase().trim();
  const pass = String(password || '');
  const now = Date.now();

  const failed = db.failedLogins[normalized] || { count: 0, lockUntil: 0 };
  if (failed.lockUntil && failed.lockUntil > now) {
    const waitMin = Math.ceil((failed.lockUntil - now) / 60000);
    return res.status(429).json({ error: `Terlalu banyak percobaan. Coba lagi dalam ${waitMin} menit.` });
  }

  const user = db.users.find((u) => u.email === normalized && u.isActive);
  if (
    !user ||
    pass.length < MIN_PASSWORD_LEN ||
    pass.length > MAX_PASSWORD_LEN ||
    !verifyPassword(pass, user.passwordHash)
  ) {
    const nextCount = (failed.count || 0) + 1;
    const lockUntil = nextCount >= 5 ? now + 15 * 60 * 1000 : 0;
    db.failedLogins[normalized] = { count: nextCount, lockUntil };
    scheduleSaveDb(db);
    return res.status(401).json({ error: 'Email atau sandi salah' });
  }

  delete db.failedLogins[normalized];

  const days = keepLoggedIn ? 30 : 1;
  const token = 'sess_' + crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(now + days * 24 * 60 * 60 * 1000).toISOString();

  db.sessions[token] = {
    token,
    userId: user.id,
    email: user.email,
    createdAt: new Date(now).toISOString(),
    expiresAt,
    userAgent: req.headers['user-agent'] || 'Unknown',
  };

  appendAudit(db, user.email, 'LOGIN', 'Berhasil login ke aplikasi web', req.ip);
  scheduleSaveDb(db);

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
  const { token, user } = req.auth;
  delete db.sessions[token];
  appendAudit(db, user.email, 'LOGOUT', 'Keluar dari sesi', req.ip);
  scheduleSaveDb(db);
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
  appendAudit(db, user.email, 'PASSWORD_CHANGE', 'Sandi akun berhasil diperbarui', req.ip);
  scheduleSaveDb(db);
  res.json({ ok: true, message: 'Sandi berhasil diubah.' });
});

app.post('/api/auth/revoke-others', requireAuth, (req, res) => {
  const { token, user } = req.auth;
  let revokedCount = 0;
  for (const [sessToken, sess] of Object.entries(db.sessions)) {
    if (sessToken !== token && (sess.userId === user.id || sess.email === user.email)) {
      delete db.sessions[sessToken];
      revokedCount += 1;
    }
  }
  appendAudit(db, user.email, 'REVOKE_SESSIONS', `Mencabut ${revokedCount} sesi di perangkat lain`, req.ip);
  scheduleSaveDb(db);
  res.json({ ok: true, revokedCount });
});

// Manajemen Pengguna (Owner)
app.get('/api/users', requireAuth, requireRole('owner'), (_req, res) => {
  res.json({ users: db.users.map(sanitizeUser) });
});

app.post('/api/users/invite', requireAuth, requireRole('owner'), (req, res) => {
  const { name, email, role } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').toLowerCase().trim();

  if (!cleanName || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'Nama dan email pegawai wajib diisi dengan benar' });
  }
  if (!['owner', 'operator', 'pengamat'].includes(role)) {
    return res.status(400).json({ error: 'Peran tidak valid' });
  }
  if (db.users.some((u) => u.email === cleanEmail)) {
    return res.status(409).json({ error: 'Email sudah terdaftar' });
  }

  const token = 'inv_' + crypto.randomBytes(16).toString('hex');
  db.invites[token] = {
    token,
    name: cleanName,
    email: cleanEmail,
    role,
    createdAt: Date.now(),
    used: false,
    createdBy: req.auth.user.email,
  };

  appendAudit(db, req.auth.user.email, 'INVITE_USER', `Undangan dibuat untuk ${cleanEmail} sebagai ${role}`, req.ip);
  scheduleSaveDb(db);

  res.json({ ok: true, token, path: `/undangan/${token}` });
});

app.get('/api/invites/:token', (req, res) => {
  const inv = db.invites[req.params.token];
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
    email: inv.email,
    role: inv.role,
    createdAt: inv.createdAt,
  });
});

app.post('/api/invites/:token/accept', (req, res) => {
  const inv = db.invites[req.params.token];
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
  if (db.users.some((u) => u.email === inv.email)) {
    return res.status(409).json({ error: 'Email sudah terdaftar.' });
  }

  const newUser = {
    id: `u-${Date.now()}`,
    name: inv.name,
    email: inv.email,
    role: inv.role,
    isActive: true,
    createdAt: new Date().toISOString(),
    passwordHash: hashPassword(pass),
  };
  db.users.push(newUser);
  inv.used = true;
  inv.usedAt = new Date().toISOString();

  appendAudit(db, inv.email, 'INVITE_ACCEPTED', `Akun dibuat via undangan dengan peran ${inv.role}`, req.ip);
  scheduleSaveDb(db);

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
    for (const [tok, sess] of Object.entries(db.sessions)) {
      if (sess.userId === target.id || sess.email === target.email) {
        delete db.sessions[tok];
      }
    }
  }
  appendAudit(db, req.auth.user.email, target.isActive ? 'ENABLE_USER' : 'DISABLE_USER', `Status ${target.email} diubah`, req.ip);
  scheduleSaveDb(db);
  res.json({ users: db.users.map(sanitizeUser) });
});

app.patch('/api/users/:id/role', requireAuth, requireRole('owner'), (req, res) => {
  const target = db.users.find((u) => u.id === req.params.id);
  const { role } = req.body || {};
  if (!target) {
    return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
  }
  if (!['owner', 'operator', 'pengamat'].includes(role)) {
    return res.status(400).json({ error: 'Peran tidak valid' });
  }
  if (target.role === 'owner' && role !== 'owner') {
    const owners = db.users.filter((u) => u.role === 'owner' && u.isActive);
    if (owners.length <= 1) {
      return res.status(400).json({ error: 'Owner terakhir tidak bisa diturunkan perannya' });
    }
  }
  target.role = role;
  appendAudit(db, req.auth.user.email, 'CHANGE_ROLE', `Peran ${target.email} diubah ke ${role}`, req.ip);
  scheduleSaveDb(db);
  res.json({ users: db.users.map(sanitizeUser) });
});

// Audit Log & Devices (Owner)
app.get('/api/audit', requireAuth, requireRole('owner'), (_req, res) => {
  res.json({ logs: db.auditLog });
});

app.get('/api/devices', requireAuth, requireRole('owner'), (_req, res) => {
  res.json({
    device: {
      ...db.device,
      espOnline: state.espOnline,
      sensorOk: state.sensorOk,
      lastSeen: state.lastDataTimestamp ? new Date(state.lastDataTimestamp).toISOString() : db.device.lastSeen,
    },
  });
});

app.post('/api/devices/rotate-key', requireAuth, requireRole('owner'), (req, res) => {
  db.device.deviceKey = 'sec_esp32_' + crypto.randomBytes(6).toString('hex');
  appendAudit(db, req.auth.user.email, 'ROTATE_DEVICE_KEY', 'Kunci rahasia ESP32 diputar', req.ip);
  scheduleSaveDb(db);
  res.json({ ok: true, deviceKey: db.device.deviceKey });
});

app.patch('/api/devices/security', requireAuth, requireRole('owner'), (req, res) => {
  const { requireDeviceKey } = req.body || {};
  db.device.requireDeviceKey = Boolean(requireDeviceKey);
  appendAudit(
    db,
    req.auth.user.email,
    'DEVICE_SECURITY_UPDATE',
    `Validasi x-device-key ESP32 diubah ke ${db.device.requireDeviceKey ? 'WAJIB' : 'OPSIONAL'}`,
    req.ip
  );
  scheduleSaveDb(db);
  res.json({ ok: true, requireDeviceKey: db.device.requireDeviceKey });
});

// ── REST API: ESP32 Telemetry & Heartbeat ───────────────────

function checkDeviceKeyIfRequired(req, res) {
  if (!db.device.requireDeviceKey) return true;
  const provided = req.headers['x-device-key'];
  if (provided !== db.device.deviceKey) {
    res.status(401).json({ error: 'Header x-device-key tidak valid atau tidak disertakan' });
    return false;
  }
  return true;
}

app.post('/api/telemetry', (req, res) => {
  if (!checkDeviceKeyIfRequired(req, res)) return;

  const body = req.body || {};
  const rawT = body.t ?? body.temperature ?? body.temp;
  const rawH = body.h ?? body.humidity ?? body.hum;

  if (body.sensorOk === false || rawT === null || rawH === null) {
    state.espOnline = true;
    state.sensorOk = false;
    state.temperature = null;
    state.humidity = null;
    state.lastDataTimestamp = Date.now();
    db.device.lastSeen = new Date().toISOString();
    resetEspTimeout();
    scheduleSaveDb(db);
    broadcastState();
    sendTelegramAlert(
      'sensorOff',
      '⚠️ <b>Sensor DHT11 Tidak Terbaca</b>\nESP32 terhubung, namun pembacaan sensor gagal (NaN).'
    );
    return res.json({
      ok: true,
      status: 'sensor_error_received',
      fan: state.fanOn,
      mode: state.mode,
    });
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

  const wasOffline = !state.espOnline;
  state.temperature = Math.round(t * 10) / 10;
  state.humidity = Math.round(h * 10) / 10;
  state.sensorOk = true;
  state.espOnline = true;
  state.lastDataTimestamp = Date.now();
  db.device.lastSeen = new Date().toISOString();

  // Agregasi data harian riil
  const today = ensureDailyEntry(db);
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

  // Rekam riwayat grafik hingga 24 jam (maks 1440 titik 1-menit)
  const now = new Date();
  const ts = now.getTime();
  const label = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
  const lastPoint = state.chartHistory[state.chartHistory.length - 1];

  if (!lastPoint || lastPoint.label !== label || state.chartHistory.length < 5) {
    state.chartHistory.push({ ts, t: state.temperature, h: state.humidity, label });
    const cutoff = ts - 24 * 60 * 60 * 1000;
    while (state.chartHistory.length > 1440 || (state.chartHistory[0]?.ts && state.chartHistory[0].ts < cutoff)) {
      state.chartHistory.shift();
    }
  } else {
    // Perbarui titik menit berjalan dengan pembacaan terbaru
    lastPoint.ts = ts;
    lastPoint.t = state.temperature;
    lastPoint.h = state.humidity;
  }

  resetEspTimeout();
  syncDbFromState();
  broadcastState();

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

  const wasOffline = !state.espOnline;
  state.espOnline = true;
  state.lastDataTimestamp = Date.now();
  db.device.lastSeen = new Date().toISOString();
  resetEspTimeout();
  scheduleSaveDb(db);

  if (wasOffline) {
    broadcastState();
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

app.get('/api/state', (_req, res) => {
  res.json(getPublicState());
});

app.get('/api/settings', (_req, res) => {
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
const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function seededRatio(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function generateMonthlyReport(year = new Date().getFullYear()) {
  const baseProfile = [
    { monthIndex: 1, baseTemp: 26.8, maxOffset: 4.5, minOffset: 4.8, baseHum: 84, spikeCount: 8, status: 'Aman', notes: 'Curah hujan tinggi, suhu sejuk. Waspadai kelembapan berlebih yang memicu jamur.' },
    { monthIndex: 2, baseTemp: 27.0, maxOffset: 4.2, minOffset: 4.5, baseHum: 82, spikeCount: 10, status: 'Aman', notes: 'Kondisi stabil. Pastikan sirkulasi udara baik setelah penyiraman.' },
    { monthIndex: 3, baseTemp: 27.8, maxOffset: 4.8, minOffset: 4.2, baseHum: 78, spikeCount: 14, status: 'Aman', notes: 'Suhu mulai menghangat. Masa tumbuh tunas anggrek sangat baik.' },
    { monthIndex: 4, baseTemp: 28.2, maxOffset: 5.1, minOffset: 4.0, baseHum: 74, spikeCount: 18, status: 'Aman', notes: 'Suhu ideal untuk pembungaan anggrek (26°C - 29°C).' },
    { monthIndex: 5, baseTemp: 28.6, maxOffset: 5.4, minOffset: 4.1, baseHum: 70, spikeCount: 22, status: 'Waspada', notes: 'Awal kemarau. Blower mulai sering bekerja di siang hari (11:00-14:00).' },
    { monthIndex: 6, baseTemp: 28.4, maxOffset: 5.2, minOffset: 4.9, baseHum: 68, spikeCount: 20, status: 'Aman', notes: 'Angin kencang kemarau, suhu malam cukup dingin (19°C).' },
    { monthIndex: 7, baseTemp: 28.2, maxOffset: 5.3, minOffset: 5.2, baseHum: 66, spikeCount: 19, status: 'Aman', notes: 'Kondisi kering sejuk. Waktu yang baik untuk pemberian pupuk bunga.' },
    { monthIndex: 8, baseTemp: 29.1, maxOffset: 5.7, minOffset: 4.6, baseHum: 63, spikeCount: 26, status: 'Waspada', notes: 'Suhu siang kerap mencapai 31.5°C. Pantau cadangan air pengabutan.' },
    { monthIndex: 9, baseTemp: 30.2, maxOffset: 6.2, minOffset: 4.2, baseHum: 58, spikeCount: 41, status: 'Bahaya', notes: '⚠️ PERLU DIWASPADAI: Puncak kemarau. Rawan suhu melewati 30°C. Risiko daun terbakar & bunga rontok prematur.' },
    { monthIndex: 10, baseTemp: 30.8, maxOffset: 6.4, minOffset: 4.0, baseHum: 56, spikeCount: 48, status: 'Bahaya', notes: '⚠️ PERLU DIWASPADAI TINGGI: Bulan terpanas. Blower wajib beroperasi maksimal & tingkatkan misting.' },
    { monthIndex: 11, baseTemp: 29.7, maxOffset: 5.8, minOffset: 4.3, baseHum: 68, spikeCount: 33, status: 'Waspada', notes: '⚠️ PERLU DIWASPADAI: Masa peralihan pancaroba. Pantau fluktuasi suhu ekstrem.' },
    { monthIndex: 12, baseTemp: 27.5, maxOffset: 4.6, minOffset: 4.4, baseHum: 80, spikeCount: 12, status: 'Aman', notes: 'Kembali ke musim hujan. Suhu normal dan anggrek kembali stabil.' },
  ];

  return baseProfile.map((p) => {
    const mm = String(p.monthIndex).padStart(2, '0');
    const prefix = `${year}-${mm}-`;
    const measuredDays = Object.values(db.dailyTelemetry).filter(
      (d) => d.date && d.date.startsWith(prefix) && d.count > 0
    );

    if (measuredDays.length > 0) {
      const totalCount = measuredDays.reduce((s, d) => s + d.count, 0);
      const sumTemp = measuredDays.reduce((s, d) => s + d.sumTemp, 0);
      const sumHum = measuredDays.reduce((s, d) => s + d.sumHum, 0);
      const avgTemp = Math.round((sumTemp / totalCount) * 10) / 10;
      const avgHumidity = Math.round(sumHum / totalCount);
      const maxTemp = Math.max(...measuredDays.map((d) => d.maxTemp ?? avgTemp));
      const minTemp = Math.min(...measuredDays.map((d) => d.minTemp ?? avgTemp));
      const heatSpikes = measuredDays.reduce((s, d) => s + (d.heatSpikes || 0), 0);

      let riskLevel = 'Aman';
      if (maxTemp >= 32.5 || heatSpikes >= 15) riskLevel = 'Bahaya';
      else if (maxTemp >= 30.2 || heatSpikes >= 5) riskLevel = 'Waspada';

      return {
        monthIndex: p.monthIndex,
        monthName: MONTH_NAMES[p.monthIndex - 1],
        year,
        avgTemp,
        maxTemp,
        minTemp,
        avgHumidity,
        heatSpikes,
        riskLevel,
        notes: `[Data Sensor Riil • ${measuredDays.length} hari tercatat] ${p.notes}`,
        source: 'measured',
        idealTempRange: '20°C - 30°C',
      };
    }

    return {
      monthIndex: p.monthIndex,
      monthName: MONTH_NAMES[p.monthIndex - 1],
      year,
      avgTemp: p.baseTemp,
      maxTemp: Math.round((p.baseTemp + p.maxOffset) * 10) / 10,
      minTemp: Math.round((p.baseTemp - p.minOffset) * 10) / 10,
      avgHumidity: p.baseHum,
      heatSpikes: p.spikeCount,
      riskLevel: p.status,
      notes: `[Estimasi Profil Iklim] ${p.notes}`,
      source: 'baseline',
      idealTempRange: '20°C - 30°C',
    };
  });
}

function generateDailyReport(year = new Date().getFullYear(), month = 1) {
  const safeMonth = Math.min(12, Math.max(1, parseInt(month, 10) || 1));
  const monthlyList = generateMonthlyReport(year);
  const monthProfile = monthlyList.find((m) => m.monthIndex === safeMonth) || monthlyList[0];
  const daysInMonth = new Date(year, safeMonth, 0).getDate();

  const days = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(safeMonth).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    const dateKey = `${year}-${mm}-${dd}`;
    const dateObj = new Date(year, safeMonth - 1, d);
    const dayName = DAY_NAMES[dateObj.getDay()];

    const measured = db.dailyTelemetry[dateKey];
    let avgTemp;
    let maxTemp;
    let minTemp;
    let avgHumidity;
    let heatSpikes;
    let source;

    if (measured && measured.count > 0) {
      avgTemp = Math.round((measured.sumTemp / measured.count) * 10) / 10;
      avgHumidity = Math.round(measured.sumHum / measured.count);
      maxTemp = measured.maxTemp ?? avgTemp;
      minTemp = measured.minTemp ?? avgTemp;
      heatSpikes = measured.heatSpikes || 0;
      source = 'measured';
    } else {
      const seed = year * 10000 + safeMonth * 100 + d;
      const r1 = seededRatio(seed);
      const r2 = seededRatio(seed + 31);
      const r3 = seededRatio(seed + 67);
      const tempShift = (r1 - 0.5) * 2.4;
      avgTemp = Math.round((monthProfile.avgTemp + tempShift) * 10) / 10;
      maxTemp = Math.round((avgTemp + 2.6 + r2 * 2.4) * 10) / 10;
      minTemp = Math.round((avgTemp - 2.4 - r3 * 1.8) * 10) / 10;
      avgHumidity = Math.min(95, Math.max(45, Math.round(monthProfile.avgHumidity + (0.5 - r1) * 12)));
      heatSpikes = maxTemp >= 32.5 ? Math.max(2, Math.round(2 + r2 * 3)) : maxTemp >= 30.2 ? 1 : 0;
      source = 'baseline';
    }

    let riskLevel = 'Aman';
    let notes = 'Suhu dan kelembapan dalam batas optimal anggrek.';
    if (maxTemp >= 32.5) {
      riskLevel = 'Bahaya';
      notes = 'Suhu siang melewati batas aman. Aktifkan blower penuh & tambah misting.';
    } else if (maxTemp >= 30.2) {
      riskLevel = 'Waspada';
      notes = 'Suhu siang cukup hangat, pantau sirkulasi udara.';
    } else if (avgHumidity >= 83) {
      notes = 'Kelembapan tinggi, pastikan sirkulasi udara lancar setelah siram.';
    }

    if (source === 'measured') {
      notes = `[Sensor Riil • ${measured.count} sampel] ${notes}`;
    } else {
      notes = `[Estimasi] ${notes}`;
    }

    days.push({
      day: d,
      date: dateKey,
      dayName,
      avgTemp,
      maxTemp,
      minTemp,
      avgHumidity,
      heatSpikes,
      riskLevel,
      notes,
      source,
    });
  }

  return {
    year,
    month: safeMonth,
    monthName: MONTH_NAMES[safeMonth - 1],
    days,
  };
}

app.get('/api/reports/daily', requireAuth, (req, res) => {
  const year = parseInt(req.query.year, 10) || new Date().getFullYear();
  const month = parseInt(req.query.month, 10) || (new Date().getMonth() + 1);
  const daily = generateDailyReport(year, month);

  const hottestDay = [...daily.days].sort((a, b) => b.maxTemp - a.maxTemp)[0];
  const coldestDay = [...daily.days].sort((a, b) => a.minTemp - b.minTemp)[0];
  const avgMonthTemp = Math.round((daily.days.reduce((sum, d) => sum + d.avgTemp, 0) / daily.days.length) * 10) / 10;
  const dangerDays = daily.days.filter((d) => d.riskLevel === 'Bahaya').length;
  const cautionDays = daily.days.filter((d) => d.riskLevel === 'Waspada').length;
  const safeDays = daily.days.filter((d) => d.riskLevel === 'Aman').length;

  res.json({
    year: daily.year,
    month: daily.month,
    monthName: daily.monthName,
    generatedAt: new Date().toISOString(),
    summary: {
      avgTemp: avgMonthTemp,
      hottestDay: { day: hottestDay.day, date: hottestDay.date, maxTemp: hottestDay.maxTemp },
      coldestDay: { day: coldestDay.day, date: coldestDay.date, minTemp: coldestDay.minTemp },
      dangerDays,
      cautionDays,
      safeDays,
    },
    days: daily.days,
  });
});

app.get('/api/reports/monthly', requireAuth, (req, res) => {
  const year = parseInt(req.query.year, 10) || new Date().getFullYear();
  const reports = generateMonthlyReport(year);

  const highRiskMonths = reports.filter((r) => r.riskLevel === 'Bahaya').map((r) => r.monthName);
  const cautionMonths = reports.filter((r) => r.riskLevel === 'Waspada').map((r) => r.monthName);
  const hottestMonth = [...reports].sort((a, b) => b.maxTemp - a.maxTemp)[0];
  const coldestMonth = [...reports].sort((a, b) => a.minTemp - b.minTemp)[0];

  res.json({
    year,
    generatedAt: new Date().toISOString(),
    summary: {
      highRiskMonths,
      cautionMonths,
      hottestMonth: { month: hottestMonth.monthName, maxTemp: hottestMonth.maxTemp },
      coldestMonth: { month: coldestMonth.monthName, minTemp: coldestMonth.minTemp },
      annualWarning: highRiskMonths.length
        ? `Bulan ${highRiskMonths.join(' dan ')} merupakan periode paling kritis yang harus diwaspadai untuk anggrek karena suhu panas ekstrim.`
        : 'Tidak ada bulan berisiko bahaya pada tahun ini.',
    },
    months: reports,
  });
});

app.get('/api/reports/export', requireAuth, (req, res) => {
  const year = parseInt(req.query.year, 10) || new Date().getFullYear();
  const mode = req.query.mode === 'daily' ? 'daily' : 'monthly';
  const selectedMonth = req.query.month;

  if (mode === 'daily') {
    const monthNum = parseInt(selectedMonth, 10) || (new Date().getMonth() + 1);
    const daily = generateDailyReport(year, monthNum);

    let csv = '\uFEFF';
    csv += '=========================================================================\r\n';
    csv += `LAPORAN HARIAN SUHU & KELEMBAPAN GREENHOUSE - ANGGREK ASTUTI\r\n`;
    csv += `Periode: ${daily.monthName} ${year} | Dicetak Pada: ${new Date().toLocaleString('id-ID')}\r\n`;
    csv += `Target Tanaman: Anggrek (Batas Aman Suhu: 20.0°C - 30.0°C)\r\n`;
    csv += '=========================================================================\r\n\r\n';

    csv += 'Tanggal,Hari,Suhu Rata-rata (°C),Suhu Maksimum (°C),Suhu Minimum (°C),Kelembapan Rata-rata (%),Lonjakan Panas (>30°C),Status Risiko,Sumber Data,Catatan\r\n';
    daily.days.forEach((d) => {
      const escapedNotes = `"${d.notes.replace(/"/g, '""')}"`;
      csv += `${d.date},${d.dayName},${d.avgTemp},${d.maxTemp},${d.minTemp},${d.avgHumidity}%,${d.heatSpikes} kali,${d.riskLevel},${d.source === 'measured' ? 'Sensor Riil' : 'Estimasi'},${escapedNotes}\r\n`;
    });

    const filename = `Rekap_Harian_Suhu_${daily.monthName}_${year}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(csv);
  }

  const reports = generateMonthlyReport(year);
  const filteredReports = selectedMonth && selectedMonth !== 'all'
    ? reports.filter((r) => r.monthIndex === parseInt(selectedMonth, 10))
    : reports;

  let csv = '\uFEFF';
  csv += '=========================================================================\r\n';
  csv += `LAPORAN REKAPITULASI IKLIM & SUHU GREENHOUSE - ANGGREK ASTUTI\r\n`;
  csv += `Tahun: ${year} | Dicetak Pada: ${new Date().toLocaleString('id-ID')}\r\n`;
  csv += `Target Tanaman: Anggrek (Batas Aman Suhu: 20.0°C - 30.0°C)\r\n`;
  csv += '=========================================================================\r\n\r\n';

  csv += 'Bulan,Tahun,Suhu Rata-rata (°C),Suhu Maksimum (°C),Suhu Minimum (°C),Kelembapan Rata-rata (%),Frekuensi Suhu Panas (>30°C),Tingkat Risiko,Sumber Data,Rekomendasi Agronomi Anggrek\r\n';
  filteredReports.forEach((r) => {
    const escapedNotes = `"${r.notes.replace(/"/g, '""')}"`;
    csv += `${r.monthName},${r.year},${r.avgTemp},${r.maxTemp},${r.minTemp},${r.avgHumidity}%,${r.heatSpikes} kali,${r.riskLevel},${r.source === 'measured' ? 'Sensor Riil' : 'Estimasi'},${escapedNotes}\r\n`;
  });

  const filename = selectedMonth && selectedMonth !== 'all'
    ? `Rekap_Suhu_Anggrek_${MONTH_NAMES[parseInt(selectedMonth, 10) - 1]}_${year}.csv`
    : `Rekap_Tahunan_Suhu_Anggrek_${year}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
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
        error: `Bot Token tidak dapat terhubung: ${check.error}`,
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
    preferences: preferences
      ? { ...telegramConfig.preferences, ...preferences }
      : telegramConfig.preferences,
  };
  saveTelegramConfig(telegramConfig);
  appendAudit(db, req.auth.user.email, 'TELEGRAM_CONFIG', 'Konfigurasi Bot Telegram diperbarui', req.ip);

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
    '🌿 <b>Tes Notifikasi Anggrek Astuti</b>\nKoneksi Bot Telegram ke server greenhouse berhasil!'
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

// ── Jalankan Server ─────────────────────────────────────────
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`\n======================================================`);
  console.log(`🌿 Anggrek Astuti Backend Server Siap`);
  console.log(`   Port Server : ${PORT}`);
  console.log(`   REST API    : http://localhost:${PORT}/api/state`);
  console.log(`   WebSocket   : ws://localhost:${PORT}/ws`);
  console.log(`   Endpoint ESP32: POST http://<IP_KOMPUTER>:${PORT}/api/telemetry`);
  console.log(`   Format Body : { "t": 28.5, "h": 65.0 }`);
  console.log(`======================================================\n`);
});
