// Koneksi ke Telegram dari internet rumah atau hotspot bisa putus sesaat.
export const TELEGRAM_TIMEOUT_MS = 5000;

export function networkErrorText(err) {
  console.warn('[Telegram] Tidak tersambung:', err.name, err.cause?.code || '');
  return 'Telegram tidak menjawab. Periksa internet di komputer server, lalu coba lagi.';
}

/** Memeriksa token. Aman diulang karena hanya membaca nama bot. */
export async function getBotInfo(botToken, { tries = 1 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${botToken}/getMe`, {
        signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
      });
      const data = await res.json();
      if (res.status === 401 || res.status === 404) {
        return { ok: false, error: 'Token ditolak Telegram. Salin ulang dari @BotFather.' };
      }
      if (!res.ok || !data.ok || !data.result) {
        return { ok: false, error: data.description || `Telegram menjawab HTTP ${res.status}` };
      }
      return { ok: true, username: data.result.username || '', firstName: data.result.first_name || '' };
    } catch (err) {
      if (attempt >= tries) return { ok: false, error: networkErrorText(err) };
    }
  }
}
