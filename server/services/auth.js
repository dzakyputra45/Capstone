// Login, sesi, dan pengaturan akun milik pengguna sendiri.
import crypto from 'node:crypto';
import { RESET_KEY } from '../config.js';
import { fail, ok } from '../lib/result.js';
import { secretsMatch, sha256 } from '../lib/security.js';
import { cleanUsername, isValidUsername, USERNAME_RULE } from '../domain/account.js';
import { clearFailures, lockedMinutes, loginLimits, recordFailure } from '../domain/login-guard.js';
import { appendAudit, hashPassword, MAX_PASSWORD_LEN, MIN_PASSWORD_LEN, sanitizeUser, verifyPassword } from '../repositories/store.js';
import { db, markDirty } from '../repositories/request-data.js';

const SESSION_DAYS = { keep: 30, short: 1 };
const INVITE_VALID_MS = 48 * 60 * 60 * 1000;
// Foto disimpan bersama data akun, jadi harus kecil (browser mengecilkannya lebih dulu)
const PHOTO_RULE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const PHOTO_MAX_CHARS = 9_000; // samakan dengan PHOTO_MAX_CHARS di src/lib/config.ts
// Dipakai saat username tidak ada, supaya lama jawabannya sama dan tidak membocorkan daftar username
const DUMMY_HASH = hashPassword(crypto.randomBytes(16).toString('hex'));
const PASSWORD_RULE = `Sandi baru harus ${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter`;

export const isValidPasswordLength = (pass) => pass.length >= MIN_PASSWORD_LEN && pass.length <= MAX_PASSWORD_LEN;

/** Sesi dari token. Data hanya menyimpan hash token, jadi data yang bocor tidak bisa dipakai untuk masuk. */
export function resolveSession(token) {
  if (!token) return null;
  const key = sha256(token);
  if (!Object.hasOwn(db.sessions, key)) return null;
  const sess = db.sessions[key];
  const user = db.users.find((u) => u.id === sess.userId);
  if (!user || !user.isActive) return null;
  return { token, key, sess, user };
}

/** Mengeluarkan akun dari semua perangkat, kecuali sesi `keepKey`. Mengembalikan jumlahnya. */
export function endSessions(user, keepKey = null) {
  const keys = Object.keys(db.sessions).filter((key) => key !== keepKey && db.sessions[key].userId === user.id);
  for (const key of keys) delete db.sessions[key];
  return keys.length;
}

/** Sandi baru selalu mengeluarkan semua perangkat yang sedang masuk. */
export function setPassword(user, plain) {
  user.passwordHash = hashPassword(plain);
  endSessions(user);
}

function lockedResult(limits) {
  const minutes = lockedMinutes(db.failedLogins, limits);
  return minutes === 0 ? null : fail(429, `Terlalu banyak percobaan. Coba lagi dalam ${minutes} menit.`);
}

export function login({ username: rawUsername, password, keepLoggedIn = true } = {}, { ip, userAgent }) {
  const username = cleanUsername(rawUsername);
  if (!isValidUsername(username)) return fail(401, 'Username atau sandi salah');
  const pass = String(password || '');
  const now = Date.now();
  const limits = loginLimits(username, ip);
  const locked = lockedResult(limits);
  if (locked) return locked;

  const user = db.users.find((u) => u.username === username && u.isActive);
  const passwordOk = pass.length <= MAX_PASSWORD_LEN && verifyPassword(pass, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !passwordOk) {
    recordFailure(db.failedLogins, limits);
    markDirty();
    return fail(401, 'Username atau sandi salah');
  }
  clearFailures(db.failedLogins, limits);

  const days = keepLoggedIn ? SESSION_DAYS.keep : SESSION_DAYS.short;
  const token = 'sess_' + crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(now + days * 24 * 60 * 60 * 1000).toISOString();
  db.sessions[sha256(token)] = {
    userId: user.id,
    createdAt: new Date(now).toISOString(),
    expiresAt,
    userAgent: String(userAgent || 'Unknown').slice(0, 200),
  };
  appendAudit(db, user.username, 'LOGIN', 'Berhasil login ke aplikasi web', ip);
  markDirty();
  return ok({ token, user: sanitizeUser(user), expiresAt });
}

export function currentSession(auth) {
  return ok({ token: auth.token, user: sanitizeUser(auth.user), expiresAt: auth.sess.expiresAt });
}

export function logout({ key, user }, ip) {
  delete db.sessions[key];
  appendAudit(db, user.username, 'LOGOUT', 'Keluar dari sesi', ip);
  markDirty();
  return ok();
}

export function changePassword({ key, user }, { currentPass, newPass } = {}, ip) {
  if (!verifyPassword(String(currentPass || ''), user.passwordHash)) return fail(400, 'Sandi sekarang salah');
  const nextPass = String(newPass || '');
  if (!isValidPasswordLength(nextPass)) return fail(400, PASSWORD_RULE);
  user.passwordHash = hashPassword(nextPass);
  endSessions(user, key);
  appendAudit(db, user.username, 'PASSWORD_CHANGE', 'Sandi akun berhasil diperbarui', ip);
  markDirty();
  return ok({ ok: true, message: 'Sandi berhasil diubah.' });
}

/** Username yang sedang dipakai akun lain, atau dipesan undangan yang belum dipakai. */
export function isUsernameTaken(username, exceptUser = null) {
  const invited = Object.values(db.invites).some(
    (inv) => !inv.used && inv.username === username && Date.now() - inv.createdAt <= INVITE_VALID_MS
  );
  return invited || db.users.some((u) => u !== exceptUser && u.username === username);
}

export function changeUsername({ user }, { password, username: rawUsername } = {}, ip) {
  if (!verifyPassword(String(password || ''), user.passwordHash)) return fail(400, 'Sandi sekarang salah');
  const username = cleanUsername(rawUsername);
  if (!isValidUsername(username)) return fail(400, USERNAME_RULE);
  if (isUsernameTaken(username, user)) return fail(409, 'Username sudah dipakai');
  const before = user.username;
  user.username = username;
  appendAudit(db, username, 'USERNAME_CHANGE', `Username diganti dari ${before} menjadi ${username}`, ip);
  markDirty();
  return ok({ ok: true, user: sanitizeUser(user) });
}

export function changePhoto({ user }, photo, ip) {
  if (photo === null) {
    delete user.photo;
  } else if (typeof photo === 'string' && photo.length <= PHOTO_MAX_CHARS && PHOTO_RULE.test(photo)) {
    user.photo = photo;
  } else {
    return fail(400, 'Foto tidak bisa dipakai. Pilih gambar JPG atau PNG lain.');
  }
  appendAudit(db, user.username, 'PHOTO_CHANGE', photo ? 'Foto profil diganti' : 'Foto profil dihapus', ip);
  markDirty();
  return ok({ ok: true, user: sanitizeUser(user) });
}

export function revokeOtherSessions({ key, user }, ip) {
  const revokedCount = endSessions(user, key);
  appendAudit(db, user.username, 'REVOKE_SESSIONS', `Mencabut ${revokedCount} sesi di perangkat lain`, ip);
  markDirty();
  return ok({ ok: true, revokedCount });
}

// ── Lupa sandi ──────────────────────────────────────────────
// Tanpa kode. Boleh dari laptop server, atau dari mana saja dengan menyebutkan RESET_KEY:
// kata sandi rahasia yang hanya diketahui pemilik proyek Vercel.
export function resetPasswordInfo(fromServerComputer) {
  return ok({ allowed: fromServerComputer, needsKey: Boolean(RESET_KEY) });
}

export function resetPassword({ resetKey, newPass, username: rawUsername } = {}, { fromServerComputer, ip }) {
  if (!fromServerComputer) {
    if (!RESET_KEY) {
      return fail(403, 'Sandi hanya bisa diubah dari laptop server. Pegawai: minta owner membuat sandi sementara.');
    }
    const limits = loginLimits('#kunci-reset', ip);
    const locked = lockedResult(limits);
    if (locked) return locked;
    if (!secretsMatch(resetKey, RESET_KEY)) {
      recordFailure(db.failedLogins, limits);
      markDirty();
      return fail(403, 'Kunci reset salah');
    }
    clearFailures(db.failedLogins, limits);
  }

  const nextPass = String(newPass || '');
  if (!isValidPasswordLength(nextPass)) return fail(400, PASSWORD_RULE);
  const username = cleanUsername(rawUsername);
  const user = db.users.find((u) => u.username === username && u.isActive);
  if (!user) return fail(404, 'Username tidak ditemukan atau akunnya nonaktif');
  setPassword(user, nextPass);
  appendAudit(db, user.username, 'PASSWORD_RESET', 'Sandi diganti lewat lupa sandi; semua sesi dikeluarkan', ip);
  return ok();
}

export { INVITE_VALID_MS };
