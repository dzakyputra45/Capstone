// Timer blower dihitung dari waktu yang berlalu, bukan dari setInterval:
// di Vercel tidak ada proses yang menyala terus. Dipanggil setiap data ESP32 masuk.
const MAX_ELAPSED_SECONDS = 120;

/**
 * Memajukan timer sampai `nowMs`. Mengubah objek `t` langsung.
 * `hot` = suhu sudah melewati batas atas + 2°C (dipakai pengaman timer).
 * Mengembalikan { fanOn } untuk blower, atau { fanOn: null } bila timer tidak berjalan.
 */
export function advanceTimer(t, nowMs, hot) {
  if (!t.timerRunning || t.mode !== 'timer') return { fanOn: null };

  const real = Math.min(MAX_ELAPSED_SECONDS, Math.max(0, (nowMs - t.timerTickedAt) / 1000));
  let elapsed = real * t.timerSpeedMultiplier;
  t.timerTickedAt = nowMs;

  const safe = t.timerSafety && hot;

  while (elapsed >= t.timerRemainingSeconds) {
    elapsed -= t.timerRemainingSeconds;
    if (t.timerType === 'once') {
      t.timerRunning = false;
      t.timerPhase = 'mati';
      t.timerRemainingSeconds = 0;
      return { fanOn: false };
    }
    const nextPhase = t.timerPhase === 'nyala' ? 'mati' : 'nyala';
    const seconds = Math.round((nextPhase === 'nyala' ? t.timerOnHours : t.timerOffHours) * 3600);
    t.timerPhase = nextPhase;
    t.timerRemainingSeconds = seconds;
    t.timerTotalSeconds = seconds;
  }

  t.timerRemainingSeconds -= elapsed;
  return { fanOn: t.timerPhase === 'nyala' || safe };
}
