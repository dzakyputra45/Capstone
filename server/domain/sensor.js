// Sensor kadang mengirim 0 saat salah baca. Suhu greenhouse di Jogja tidak pernah serendah ini.
const MIN_PLAUSIBLE_TEMP = 5;
const MAX_BAD_READINGS = 3;

/**
 * 'ok'     = bacaan wajar
 * 'skip'   = salah baca sesaat, abaikan dan pakai bacaan sebelumnya
 * 'failed' = salah baca berturut-turut, anggap sensor rusak
 */
export function createReadingFilter(initialBadReadings = 0) {
  let badReadings = initialBadReadings;
  const judge = (temperature, humidity) => {
    if (temperature >= MIN_PLAUSIBLE_TEMP && humidity > 0) {
      badReadings = 0;
      return 'ok';
    }
    badReadings += 1;
    return badReadings < MAX_BAD_READINGS ? 'skip' : 'failed';
  };
  // Hitungan disimpan antar permintaan karena di Vercel tiap permintaan bisa dilayani instance berbeda
  judge.badCount = () => badReadings;
  return judge;
}
