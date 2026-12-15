import crypto from 'crypto';
import { dayKey } from './clock.js';

export const MIN_PASSWORD_LEN = 10;
export const MAX_PASSWORD_LEN = 32;
export const BLOWER_TOTAL_KW = 0.72; // Estimasi 4 unit blower x 180W

const KEEP_DAYS = 800;

export function hashPassword(plain, existingSalt = null) {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(plain, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(String(plain), salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

// Di Vercel, sandi bawaan yang tertulis di GitHub tidak boleh dipakai
function seedPassword() {
  const fromEnv = process.env.DEFAULT_DEMO_PASSWORD;
  if (fromEnv) {
    if (fromEnv.length < MIN_PASSWORD_LEN || fromEnv.length > MAX_PASSWORD_LEN) {
      throw new Error(`DEFAULT_DEMO_PASSWORD harus ${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter`);
    }
    return fromEnv;
  }
  if (process.env.VERCEL) {
    throw new Error(
      `Isi environment variable DEFAULT_DEMO_PASSWORD (${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter) di Vercel, lalu deploy ulang. Sandi ini dipakai untuk akun pertama.`
    );
  }
  return 'AnggrekAstuti123!';
}

function createDefaultUsers() {
  const defaultHash = hashPassword(seedPassword());
  return [
    { id: 'u-1', name: 'Astuti', email: 'owner@anggrekastuti.id', role: 'owner', isActive: true, createdAt: '2026-01-01T08:00:00.000Z', passwordHash: defaultHash },
    { id: 'u-2', name: 'Budi', email: 'budi@anggrekastuti.id', role: 'operator', isActive: true, createdAt: '2026-02-15T09:30:00.000Z', passwordHash: defaultHash },
    { id: 'u-3', name: 'Siti', email: 'siti@anggrekastuti.id', role: 'pengamat', isActive: true, createdAt: '2026-03-10T14:20:00.000Z', passwordHash: defaultHash },
  ];
}

function createDefaultDb() {
  return {
    settings: {
      upperThreshold: 30,
      lowerThreshold: 25,
      settingsVersion: 1,
      settingsUpdatedBy: 'Sistem',
      settingsUpdatedAt: new Date().toISOString(),
    },
    blower: {
      mode: 'auto',
      fanOn: false,
      timerType: 'once',
      timerOnHours: 1,
      timerOffHours: 2,
      timerSafety: true,
      timerRunning: false,
      timerPhase: 'nyala',
      timerRemainingSeconds: 3600,
      timerTotalSeconds: 3600,
      timerSpeedMultiplier: 1,
      timerTickedAt: Date.now(),
    },
    // Pembacaan sensor terakhir dan status alat (di Vercel tidak ada memori yang tersisa antar permintaan)
    live: {
      temperature: null,
      humidity: null,
      sensorOk: false,
      espOnline: false,
      lastDataTimestamp: null,
      lastChartMinute: 0,
    },
    telegramCooldowns: { tempHigh: 0, sensorOff: 0 },
    dailyTelemetry: {},
    users: createDefaultUsers(),
    invites: {},
    sessions: {},
    failedLogins: {},
    device: {
      id: 'gh-node-esp32-01',
      name: 'ESP32 Node A (Kontrol Blower & Sensor)',
      firmwareVersion: 'v2.4.1',
      protocol: 'HTTP REST',
      telemetryEndpoint: '/api/telemetry',
      heartbeatEndpoint: '/api/heartbeat',
      deviceKey: 'sec_esp32_' + crypto.randomBytes(6).toString('hex'),
      // Di internet, kunci perangkat wajib sejak awal
      requireDeviceKey: Boolean(process.env.VERCEL),
      lastSeen: null,
    },
    // Dikirim ke penyimpanan log saat permintaan selesai, terbaru di depan
    pendingAudit: [
      {
        id: 'aud-1',
        timestamp: new Date().toISOString(),
        userEmail: 'Sistem',
        action: 'SYSTEM_START',
        details: 'Sistem ESP32 & Web Monitor diinisialisasi',
        ip: '127.0.0.1',
      },
    ],
  };
}

const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Membentuk objek data kerja dari data yang tersimpan (atau data awal kalau belum ada). */
export function hydrateDb(core) {
  const defaults = createDefaultDb();
  if (!core) return defaults;

  // db.json sempat memakai username; kembalikan ke email
  for (const record of [...(core.users || []), ...Object.values(core.invites || {})]) {
    if (record.username && !record.email) record.email = `${record.username}@anggrekastuti.id`;
    delete record.username;
  }

  const now = Date.now();
  const sessions = {};
  for (const [token, sess] of Object.entries(isObject(core.sessions) ? core.sessions : {})) {
    if (new Date(sess.expiresAt).getTime() >= now) sessions[token] = sess;
  }
  const oldestDay = dayKey(new Date(now - KEEP_DAYS * 86_400_000));
  const dailyTelemetry = {};
  for (const [day, entry] of Object.entries(isObject(core.dailyTelemetry) ? core.dailyTelemetry : {})) {
    if (day >= oldestDay) dailyTelemetry[day] = entry;
  }

  const { chartHistory: _chart, auditLog: _audit, ...rest } = core;
  return {
    ...defaults,
    ...rest,
    settings: { ...defaults.settings, ...(core.settings || {}) },
    blower: { ...defaults.blower, ...(core.blower || {}) },
    live: { ...defaults.live, ...(core.live || {}) },
    telegramCooldowns: { ...defaults.telegramCooldowns, ...(core.telegramCooldowns || {}) },
    dailyTelemetry,
    users: Array.isArray(core.users) && core.users.length > 0 ? core.users : defaults.users,
    invites: isObject(core.invites) ? core.invites : {},
    sessions,
    failedLogins: isObject(core.failedLogins) ? core.failedLogins : {},
    device: { ...defaults.device, ...(core.device || {}) },
    pendingAudit: [],
  };
}

/** Bagian yang disimpan sebagai data inti (tanpa log audit yang belum terkirim). */
export function coreOf(db) {
  const { pendingAudit: _pending, ...core } = db;
  return core;
}

export const getTodayKey = dayKey;

export function ensureDailyEntry(db, dateKey = getTodayKey()) {
  if (!db.dailyTelemetry[dateKey]) {
    db.dailyTelemetry[dateKey] = {
      date: dateKey,
      sumTemp: 0,
      sumHum: 0,
      count: 0,
      maxTemp: null,
      minTemp: null,
      heatSpikes: 0,
      lastSpikeTs: 0,
      blowerOnSeconds: 0,
      blowerCycles: 0,
    };
  }
  return db.dailyTelemetry[dateKey];
}

export function appendAudit(db, userEmail, action, details, ip = '127.0.0.1') {
  const entry = {
    id: `aud-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    timestamp: new Date().toISOString(),
    userEmail: userEmail || 'Sistem',
    action,
    details,
    ip: String(ip || '127.0.0.1').replace(/^::ffff:/, ''),
  };
  db.pendingAudit.unshift(entry);
  return entry;
}

export function sanitizeUser(u) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    isActive: u.isActive,
    createdAt: u.createdAt,
  };
}
