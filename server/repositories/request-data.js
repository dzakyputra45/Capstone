// Data untuk satu permintaan. Di Vercel tidak ada memori yang bertahan antar permintaan, jadi setiap
// permintaan memuat data dari penyimpanan (hydrate), diproses service, lalu disimpan (persist) sebelum membalas.
// Permintaan diproses satu per satu (lihat lock di storage.js), jadi objek di sini aman dipakai bersama.
import { DB_PATH } from '../config.js';
import { logMessage } from '../lib/security.js';
import { createStorage } from './storage.js';
import { coreOf, hydrateDb, takeGeneratedSeedPassword } from './store.js';
import { loadLegacyTelegramConfig } from './telegram-config.js';

const CHART_CACHE_MS = 20_000;
const CHART_MAX_POINTS = 1440;
const PENDING_TASKS_TIMEOUT_MS = 6000;

/** Data tersimpan (akun, sesi, pengaturan, rekap harian, dst). Objeknya tetap, isinya diganti tiap permintaan. */
export const db = {};
/** Status blower dan sensor yang sedang berjalan, dibentuk dari `db` lewat buildState. */
export const state = {};
/** Hal lain milik permintaan ini. */
export const ctx = {
  dirty: false,
  pendingChartPoints: [],
  pendingTasks: [], // pengiriman Telegram yang harus selesai sebelum membalas
};

/** Menandai data berubah; penyimpanan dilakukan sekali di akhir permintaan. */
export function markDirty() {
  ctx.dirty = true;
}

/** Status yang berjalan, dibentuk dari data tersimpan. */
export function buildState(d) {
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

/** Menyalin status yang berjalan kembali ke data tersimpan. */
export function syncDbFromState() {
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
  ctx.dirty = true;
}

// ── Penyimpanan ─────────────────────────────────────────────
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

/** Penyimpanan yang sudah siap. Melempar kesalahan bila tidak bisa dibuka. */
export async function getStorage() {
  await storageReady;
  if (storageError) throw storageError;
  return storage;
}

/** Database baru tanpa DEFAULT_DEMO_PASSWORD: sandi acak owner pertama ditampilkan sekali di terminal. */
function announceSeedPassword() {
  const password = takeGeneratedSeedPassword();
  if (!password) return false;
  console.log('\n======================================================');
  console.log('🔑 Akun owner pertama dibuat. Catat sandi ini, hanya ditampilkan sekali:');
  console.log(`   Username : owner`);
  console.log(`   Sandi    : ${password}`);
  console.log('   Ganti sandinya setelah masuk lewat menu Akun & Keamanan.');
  console.log('======================================================\n');
  return true;
}

export async function hydrate() {
  const core = await storage.loadCore();
  const fresh = hydrateDb(core);
  // Sandi acak langsung disimpan, supaya yang ditampilkan di terminal memang yang berlaku
  // walau permintaan pertama hanya membaca. Hanya terjadi di laptop (di Vercel sandi wajib dari env).
  if (announceSeedPassword()) await storage.saveCore(coreOf(fresh));
  for (const key of Object.keys(db)) delete db[key];
  Object.assign(db, fresh);
  Object.assign(state, buildState(db));
  ctx.dirty = !core;
  ctx.pendingChartPoints = [];
  ctx.pendingTasks = [];
  if (!db.telegram) {
    db.telegram = loadLegacyTelegramConfig(); // sekali saja: dari file lama atau environment variable
    ctx.dirty = true;
  }
}

const chartCache = { at: 0, data: [] };
const withTimeout = (promise, ms) => Promise.race([promise, new Promise((resolve) => setTimeout(resolve, ms))]);

export async function persist() {
  const writes = [];
  const hadAudit = db.pendingAudit.length > 0;
  if (hadAudit) {
    writes.push(storage.pushAudit(db.pendingAudit));
    db.pendingAudit = [];
  }
  if (ctx.pendingChartPoints.length > 0) {
    const points = ctx.pendingChartPoints;
    writes.push(
      (async () => {
        for (const point of points) await storage.pushChart(point);
        if (chartCache.at > 0) chartCache.data = [...chartCache.data, ...points].slice(-CHART_MAX_POINTS);
      })()
    );
  }
  // Setiap tindakan yang dicatat di log audit mengubah data; jangan bergantung pada tiap handler untuk menandainya
  if (ctx.dirty || hadAudit) writes.push(storage.saveCore(coreOf(db)));
  await Promise.all(writes);
  await withTimeout(Promise.allSettled(ctx.pendingTasks), PENDING_TASKS_TIMEOUT_MS);
}

/** Titik grafik 24 jam terakhir, disimpan sebentar supaya tidak membaca database tiap permintaan. */
export async function loadChart() {
  const store = await getStorage();
  if (Date.now() - chartCache.at > CHART_CACHE_MS) {
    chartCache.data = await store.loadChart();
    chartCache.at = Date.now();
  }
  return chartCache.data;
}

/** Log aktivitas: yang belum tersimpan di depan, lalu yang sudah tersimpan (terbaru lebih dulu). */
export async function loadAudit() {
  return [...db.pendingAudit, ...(await storage.loadAudit())];
}
