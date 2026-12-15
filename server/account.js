import crypto from 'crypto';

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
  const { host = '', origin, forwarded } = req.headers;
  if (!LOOPBACK.has(req.socket.remoteAddress)) return false;
  if (forwarded || req.headers['x-forwarded-for']) return false;
  if (!LOCAL_HOST.test(host)) return false;
  return origin === undefined || origin === `http://${host}`;
}
