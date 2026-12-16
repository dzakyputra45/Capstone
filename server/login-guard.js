// Membatasi tebakan sandi. Hitungan dipisah per alamat, supaya orang lain yang sengaja salah
// berkali-kali tidak bisa mengunci pemilik akun dari jauh.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ENTRIES = 1000;

/** Daftar [kunci, batas] yang dihitung untuk satu percobaan masuk. */
export function loginLimits(name, ip) {
  return [
    [`akun+alamat:${name}|${ip}`, 5],
    [`alamat:${ip}`, 20],
    [`akun:${name}`, 50],
  ];
}

export function lockedMinutes(store, limits, now = Date.now()) {
  const until = Math.max(0, ...limits.map(([key]) => store[key]?.lockUntil ?? 0));
  return until > now ? Math.ceil((until - now) / 60_000) : 0;
}

export function recordFailure(store, limits, now = Date.now()) {
  for (const [key, max] of limits) {
    const previous = store[key] && now - store[key].at < WINDOW_MS ? store[key].count : 0;
    const count = previous + 1;
    store[key] = { count, at: now, lockUntil: count >= max ? now + WINDOW_MS : 0 };
  }
}

/** Setelah berhasil, hanya hitungan akun di alamat itu yang dihapus. */
export function clearFailures(store, limits) {
  delete store[limits[0][0]];
}

/** Membuang catatan lama, dan membatasi jumlahnya agar data tidak bisa dibanjiri. */
export function pruneAttempts(store, now = Date.now()) {
  const recent = Object.entries(store).filter(([, e]) => now - (e?.at ?? -Infinity) < WINDOW_MS);
  recent.sort((a, b) => b[1].at - a[1].at);
  return Object.fromEntries(recent.slice(0, MAX_ENTRIES));
}
