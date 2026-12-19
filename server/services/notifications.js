// Notifikasi Telegram: mengirim peringatan dan mengelola pengaturan bot.
import { IS_VERCEL } from '../config.js';
import { ok } from '../lib/result.js';
import { getBotInfo, networkErrorText, TELEGRAM_TIMEOUT_MS } from '../lib/telegram-api.js';
import { appendAudit } from '../repositories/store.js';
import { ctx, db, markDirty } from '../repositories/request-data.js';
import { DEFAULT_PREFERENCES, normalizeRecipients, toStoredTelegramConfig } from '../repositories/telegram-config.js';

const ALERT_COOLDOWN_MS = 5 * 60 * 1000;
const TEST_TIMEOUT_MS = IS_VERCEL ? TELEGRAM_TIMEOUT_MS : 15_000;

const config = () => db.telegram;
const recipientsOf = (cfg) => normalizeRecipients(cfg.recipients, cfg.chatId);

// Di Vercel cukup sekali, supaya tidak melewati batas waktu kunci database
const verifyBotToken = (botToken) => getBotInfo(botToken, { tries: IS_VERCEL ? 1 : 3 });

function saveConfig(cfg) {
  db.telegram = toStoredTelegramConfig(cfg);
  markDirty();
}

async function sendToChat(botToken, chatId, text, timeoutMs) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      const desc = data.description || `HTTP ${res.status}`;
      const friendly = /chat not found|initiate conversation|blocked/i.test(desc)
        ? `${desc} (pastikan akun ini sudah klik /start di bot)`
        : desc;
      return { ok: false, chatId, error: friendly };
    }
    return { ok: true, chatId };
  } catch (err) {
    return { ok: false, chatId, error: networkErrorText(err) };
  }
}

/** Mengirim pesan ke semua penerima. Berhasil bila minimal satu penerima menerimanya. */
async function sendMessage(text, timeoutMs = TELEGRAM_TIMEOUT_MS) {
  const cfg = config();
  const recipients = recipientsOf(cfg);
  if (!cfg.botToken || recipients.length === 0) {
    return { ok: false, error: 'Bot Token atau akun Telegram tujuan belum diisi.', sentCount: 0, total: 0, failed: [] };
  }

  const results = await Promise.all(recipients.map((r) => sendToChat(cfg.botToken, r.chatId, text, timeoutMs)));
  const succeeded = results.filter((r) => r.ok);
  const failed = results.filter((r) => !r.ok);

  if (succeeded.length === 0) {
    return { ok: false, error: failed.map((f) => `${f.chatId}: ${f.error}`).join('; '), sentCount: 0, total: results.length, failed };
  }
  return { ok: true, sentCount: succeeded.length, total: results.length, failed };
}

/**
 * Peringatan otomatis (blower menyala, suhu tinggi, sensor gagal, alat terputus).
 * Mengikuti pilihan owner, dan suhu tinggi/sensor gagal paling sering sekali tiap 5 menit.
 */
export function sendAlert(type, text) {
  const cfg = config();
  if (!cfg.enabled) return;
  if (!cfg.botToken || recipientsOf(cfg).length === 0) return;
  if (cfg.preferences && cfg.preferences[type] === false) return;

  if (type === 'tempHigh' || type === 'sensorOff') {
    const now = Date.now();
    if (now - (db.telegramCooldowns[type] || 0) < ALERT_COOLDOWN_MS) return;
    db.telegramCooldowns[type] = now;
    markDirty();
  }

  // Harus selesai sebelum membalas: fungsi Vercel dihentikan setelah balasan terkirim
  ctx.pendingTasks.push(sendMessage(text).then((r) => {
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

function maskToken(token) {
  if (!token || token.length < 12) return token ? '••••••' : '';
  return `${token.slice(0, 6)}••••••${token.slice(-4)}`;
}

/** Pengaturan yang boleh dilihat owner: token selalu tersamar. */
export function getPublicConfig() {
  const cfg = config();
  const recipients = recipientsOf(cfg);
  return {
    configured: Boolean(cfg.botToken && recipients.length > 0),
    hasToken: Boolean(cfg.botToken),
    maskedToken: maskToken(cfg.botToken),
    botUsername: cfg.botUsername || '',
    botName: cfg.botName || '',
    chatId: recipients[0]?.chatId || '',
    recipients,
    enabled: cfg.enabled,
    preferences: cfg.preferences,
  };
}

export async function updateConfig(input, actor, ip) {
  const current = config();
  const { botToken, chatId, recipients, enabled, preferences } = input || {};
  const hasNewToken = typeof botToken === 'string' && botToken.trim() !== '';
  const nextToken = hasNewToken ? botToken.trim() : current.botToken;

  let botUsername = current.botUsername || '';
  let botName = current.botName || '';
  if (hasNewToken || (nextToken && !botUsername)) {
    const check = await verifyBotToken(nextToken);
    if (!check.ok) return { status: 400, body: { ok: false, error: check.error } };
    botUsername = check.username;
    botName = check.firstName;
  }

  let nextRecipients = recipientsOf(current);
  if (Array.isArray(recipients)) {
    nextRecipients = normalizeRecipients(recipients);
  } else if (typeof chatId === 'string' && chatId.trim() !== '') {
    nextRecipients = normalizeRecipients([...nextRecipients, ...chatId.split(',').map((s) => s.trim()).filter(Boolean)]);
  }

  saveConfig({
    botToken: nextToken,
    botUsername,
    botName,
    recipients: nextRecipients,
    enabled: typeof enabled === 'boolean' ? enabled : current.enabled,
    preferences: Object.fromEntries(
      Object.entries({ ...DEFAULT_PREFERENCES, ...current.preferences }).map(([key, value]) => [
        key,
        typeof preferences?.[key] === 'boolean' ? preferences[key] : value,
      ])
    ),
  });
  appendAudit(db, actor.username, 'TELEGRAM_CONFIG', 'Konfigurasi Bot Telegram diperbarui', ip);
  return ok({ ok: true, ...getPublicConfig() });
}

/** Memeriksa ulang token yang tersimpan dan memperbarui nama bot. */
export async function verifyBot() {
  const cfg = config();
  if (!cfg.botToken) return ok({ ok: false, configured: false, error: 'Bot Token belum diisi.' });
  const check = await verifyBotToken(cfg.botToken);
  if (!check.ok) return ok({ ok: false, configured: true, error: check.error });
  saveConfig({ ...cfg, botUsername: check.username, botName: check.firstName });
  return ok({ ok: true, configured: true, username: check.username, firstName: check.firstName });
}

export async function sendTestMessage() {
  const result = await sendMessage('🌿 <b>Tes Notifikasi Anggrek Astuti</b>\nKoneksi Bot Telegram ke server greenhouse berhasil!', TEST_TIMEOUT_MS);
  if (!result.ok) return { status: 400, body: { ok: false, error: result.error } };
  const message =
    result.failed && result.failed.length > 0
      ? `Pesan tes terkirim ke ${result.sentCount}/${result.total} akun. Gagal pada: ${result.failed.map((f) => `${f.chatId} (${f.error})`).join(', ')}`
      : `Pesan tes berhasil dikirim ke semua (${result.sentCount}) akun Telegram!`;
  return ok({ ok: true, message, sentCount: result.sentCount, total: result.total, failed: result.failed });
}

