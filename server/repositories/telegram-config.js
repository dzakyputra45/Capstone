// Bentuk data pengaturan Telegram dan cara membacanya dari sumber lama.
import fs from 'node:fs';
import { LEGACY_TELEGRAM_CONFIG_PATH, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } from '../config.js';

export const DEFAULT_PREFERENCES = Object.freeze({
  fanOn: true,
  sensorOff: true,
  tempHigh: true,
  espOffline: true,
});

/** Daftar penerima tanpa duplikat. Menerima daftar string, daftar objek, atau chatId lama berisi koma. */
export function normalizeRecipients(input, fallbackChatId = '') {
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

function defaultConfig() {
  return {
    botToken: TELEGRAM_BOT_TOKEN,
    botUsername: '',
    botName: '',
    recipients: normalizeRecipients(TELEGRAM_CHAT_ID.split(',')),
    enabled: false,
    preferences: { ...DEFAULT_PREFERENCES },
  };
}

/** Pengaturan dari file lama atau environment variable. Dipakai sekali, saat database belum punya pengaturan Telegram. */
export function loadLegacyTelegramConfig() {
  try {
    if (fs.existsSync(LEGACY_TELEGRAM_CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LEGACY_TELEGRAM_CONFIG_PATH, 'utf-8'));
      return {
        ...defaultConfig(),
        ...parsed,
        recipients: normalizeRecipients(parsed.recipients, parsed.chatId),
        preferences: { ...DEFAULT_PREFERENCES, ...(parsed.preferences || {}) },
      };
    }
  } catch (err) {
    console.error('[Telegram] Gagal membaca telegram-config.json:', err.message);
  }
  return defaultConfig();
}

/** Bentuk yang disimpan di database. */
export function toStoredTelegramConfig(cfg) {
  return {
    botToken: cfg.botToken,
    botUsername: cfg.botUsername || '',
    botName: cfg.botName || '',
    recipients: normalizeRecipients(cfg.recipients),
    enabled: Boolean(cfg.enabled),
    preferences: cfg.preferences,
  };
}
