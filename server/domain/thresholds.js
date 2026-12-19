// Ambang suhu bebas diatur, selama masih bisa diukur sensor SHT30 (-40 sampai 125°C).
// Samakan dengan src/lib/schemas.ts dan esp32/greenhouse_esp32/fallback.h.
const MIN_TEMP = -40;
const MAX_TEMP = 125;

export const THRESHOLD_RULE = `Ambang atas harus lebih tinggi dari ambang bawah (rentang sensor ${MIN_TEMP} sampai ${MAX_TEMP}°C)`;

const round1 = (value) => Math.round(value * 10) / 10;

/** Ambang yang sudah dibulatkan ke 0,1°C, atau null kalau tidak bisa dipakai. */
export function parseThresholds(rawUpper, rawLower) {
  if (!Number.isFinite(rawUpper) || !Number.isFinite(rawLower)) return null;
  const upper = round1(rawUpper);
  const lower = round1(rawLower);
  if (upper <= lower || lower < MIN_TEMP || upper > MAX_TEMP) return null;
  return { upper, lower };
}
