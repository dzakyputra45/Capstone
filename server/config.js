// Semua pengaturan server yang dibaca dari environment, di satu tempat.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeBasePath } from './lib/base-path.js';

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));

export const IS_VERCEL = Boolean(process.env.VERCEL);
export const PORT = process.env.PORT || 3001;

/** Folder tempat aplikasi dipasang, misalnya "/anggria/". Samakan dengan VITE_BASE_PATH saat build. */
export const BASE_PATH = normalizeBasePath(process.env.BASE_PATH);

export const DIST_DIR = path.resolve(SERVER_DIR, '..', 'dist');
export const DB_PATH = process.env.DATA_FILE || path.join(SERVER_DIR, 'data', 'db.json');
/** Pengaturan Telegram versi lama (sebelum disimpan di database). Hanya dibaca sekali untuk dipindahkan. */
export const LEGACY_TELEGRAM_CONFIG_PATH = path.join(SERVER_DIR, 'telegram-config.json');
export const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
export const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';

/** Batas isi permintaan sesuai SOP (sekitar 10 KB). */
export const BODY_LIMIT = '10kb';

/** ESP32 mengirim data tiap ~10 detik. Tanpa data selama ini, alat dianggap offline. */
export const ESP_TIMEOUT_MS = Number(process.env.ESP_TIMEOUT_MS) || 45_000;

/** Kunci untuk lupa sandi owner dari internet. Diabaikan bila kurang dari 16 karakter. */
export const RESET_KEY = (process.env.RESET_KEY || '').length >= 16 ? process.env.RESET_KEY : '';
if (process.env.RESET_KEY && !RESET_KEY) console.warn('[Auth] RESET_KEY diabaikan karena kurang dari 16 karakter');

/** Pengecekan alat offline terjadwal dari Vercel. */
export const CRON_SECRET = process.env.CRON_SECRET || '';
