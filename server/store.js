import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const DEFAULT_DEMO_PASSWORD = process.env.DEFAULT_DEMO_PASSWORD || 'AnggrekAstuti123!';
export const MIN_PASSWORD_LEN = 10;
export const MAX_PASSWORD_LEN = 32;
export const BLOWER_TOTAL_KW = 0.72; // Estimasi 4 unit blower x 180W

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

function createDefaultUsers() {
  const defaultHash = hashPassword(DEFAULT_DEMO_PASSWORD);
  return [
    {
      id: 'u-1',
      name: 'Astuti',
      email: 'owner@anggrekastuti.id',
      role: 'owner',
      isActive: true,
      createdAt: '2026-01-01T08:00:00.000Z',
      passwordHash: defaultHash,
    },
    {
      id: 'u-2',
      name: 'Budi',
      email: 'budi@anggrekastuti.id',
      role: 'operator',
      isActive: true,
      createdAt: '2026-02-15T09:30:00.000Z',
      passwordHash: defaultHash,
    },
    {
      id: 'u-3',
      name: 'Siti',
      email: 'siti@anggrekastuti.id',
      role: 'pengamat',
      isActive: true,
      createdAt: '2026-03-10T14:20:00.000Z',
      passwordHash: defaultHash,
    },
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
    },
    chartHistory: [],
    dailyTelemetry: {},
    users: createDefaultUsers(),
    invites: {},
    sessions: {},
    failedLogins: {},
    auditLog: [
      {
        id: 'aud-1',
        timestamp: new Date().toISOString(),
        userEmail: 'owner@anggrekastuti.id',
        action: 'SYSTEM_START',
        details: 'Sistem ESP32 & Web Monitor diinisialisasi',
        ip: '127.0.0.1',
      },
    ],
    device: {
      id: 'gh-node-esp32-01',
      name: 'ESP32 Node A (Kontrol Blower & Sensor)',
      firmwareVersion: 'v2.4.1',
      protocol: 'HTTP REST + WebSocket',
      telemetryEndpoint: '/api/telemetry',
      heartbeatEndpoint: '/api/heartbeat',
      deviceKey: 'sec_esp32_' + crypto.randomBytes(6).toString('hex'),
      requireDeviceKey: false,
      lastSeen: null,
    },
  };
}

export function loadDb() {
  const defaults = createDefaultDb();
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
      return {
        ...defaults,
        ...parsed,
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
        blower: { ...defaults.blower, ...(parsed.blower || {}) },
        chartHistory: Array.isArray(parsed.chartHistory) ? parsed.chartHistory : [],
        dailyTelemetry: parsed.dailyTelemetry && typeof parsed.dailyTelemetry === 'object' ? parsed.dailyTelemetry : {},
        users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : defaults.users,
        invites: parsed.invites && typeof parsed.invites === 'object' ? parsed.invites : {},
        sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
        failedLogins: parsed.failedLogins && typeof parsed.failedLogins === 'object' ? parsed.failedLogins : {},
        auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : defaults.auditLog,
        device: { ...defaults.device, ...(parsed.device || {}) },
      };
    }
  } catch (err) {
    console.error('[Store] Gagal membaca db.json, menggunakan default:', err.message);
  }
  saveDbImmediate(defaults);
  return defaults;
}

let saveTimer = null;

export function saveDbImmediate(db) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmpPath, DB_PATH);
  } catch (err) {
    console.error('[Store] Gagal menyimpan db.json:', err.message);
  }
}

export function scheduleSaveDb(db) {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveDbImmediate(db);
  }, 500);
}

export function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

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
  db.auditLog.unshift(entry);
  if (db.auditLog.length > 500) {
    db.auditLog.length = 500;
  }
  scheduleSaveDb(db);
  return entry;
}

export function sanitizeUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    isActive: u.isActive,
    createdAt: u.createdAt,
  };
}
