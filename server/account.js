import crypto from 'crypto';

export const USERNAME_RULE = 'Username harus 3–20 karakter: huruf kecil, angka, titik, atau garis';

export function cleanUsername(input) {
  return String(input ?? '').toLowerCase().trim();
}

export function isValidUsername(name) {
  return /^[a-z0-9._-]{3,20}$/.test(name);
}

/** Akun dan undangan lama hanya punya email; bagian sebelum @ dijadikan username. Email tidak dihapus. */
export function assignUsernames(records) {
  const taken = new Set(records.map((r) => r.username).filter(Boolean));
  for (const record of records) {
    if (record.username) continue;
    const base = cleanUsername(record.email).split('@')[0].replace(/[^a-z0-9._-]/g, '').slice(0, 17).padEnd(3, '0');
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base}${n}`;
    taken.add(name);
    record.username = name;
  }
}

// Tanpa 0, o, 1, i, l, u supaya tidak salah baca
const ALPHABET = '23456789abcdefghjkmnpqrstvwxyz';

export function generateTempPassword() {
  const chars = Array.from({ length: 12 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  return chars.match(/.{4}/g).join('-');
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

// Benar hanya jika halaman dibuka di laptop server sendiri (http://localhost:3001).
// Alamat IP saja tidak cukup: permintaan HP lewat proxy Vite, dan permintaan dari
// situs lain yang dibuka di laptop, juga terlihat datang dari 127.0.0.1.
export function isServerComputer(req) {
  if (process.env.VERCEL) return false;
  const { host = '', origin, forwarded } = req.headers;
  if (!LOOPBACK.has(req.socket.remoteAddress)) return false;
  if (forwarded || req.headers['x-forwarded-for']) return false;
  if (!LOCAL_HOST.test(host)) return false;
  return origin === undefined || origin === `http://${host}`;
}
