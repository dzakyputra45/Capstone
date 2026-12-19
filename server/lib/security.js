import crypto from 'crypto';

// Sama dengan "headers" di vercel.json (halaman di Vercel dikirim tanpa melewati Express)
export const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

/** Perbandingan rahasia yang lamanya tidak bergantung pada berapa huruf yang benar. */
export function secretsMatch(a, b) {
  return crypto.timingSafeEqual(Buffer.from(sha256(a ?? '')), Buffer.from(sha256(b ?? '')));
}

export function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Kesalahan yang pesannya memang ditujukan untuk pengguna. */
export function publicError(message, code) {
  return Object.assign(new Error(message), { expose: true, code });
}

/** Pesan Upstash memuat seluruh perintah, termasuk isi data. Bagian itu tidak boleh masuk log. */
export function logMessage(err) {
  return String(err?.message ?? err).split(', command was')[0].slice(0, 200);
}
