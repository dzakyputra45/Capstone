// Kelola pengguna oleh owner: undangan, status aktif, peran, sandi sementara, dan hapus akun.
import crypto from 'node:crypto';
import { fail, ok } from '../lib/result.js';
import { cleanUsername, generateTempPassword, isValidUsername, USERNAME_RULE } from '../domain/account.js';
import { appendAudit, hashPassword, MAX_PASSWORD_LEN, MIN_PASSWORD_LEN, ROLE, ROLES, sanitizeUser } from '../repositories/store.js';
import { db, markDirty } from '../repositories/request-data.js';
import { endSessions, INVITE_VALID_MS, isValidPasswordLength, setPassword } from './auth.js';

const NAME_MAX = 60;
const userList = () => ok({ users: db.users.map(sanitizeUser) });
const findUser = (id) => db.users.find((u) => u.id === id);
const activeOwnerCount = () => db.users.filter((u) => u.role === ROLE.OWNER && u.isActive).length;

export function listUsers() {
  return userList();
}

export function createInvite({ name, username: rawUsername, role } = {}, actor, ip) {
  const cleanName = String(name || '').trim().slice(0, NAME_MAX);
  const username = cleanUsername(rawUsername);
  if (!cleanName) return fail(400, 'Nama pegawai wajib diisi');
  if (!isValidUsername(username)) return fail(400, USERNAME_RULE);
  if (!ROLES.includes(role)) return fail(400, 'Peran tidak valid');
  if (db.users.some((u) => u.username === username)) return fail(409, 'Username sudah dipakai');

  const token = 'inv_' + crypto.randomBytes(16).toString('hex');
  db.invites[token] = { token, name: cleanName, username, role, createdAt: Date.now(), used: false, createdBy: actor.username };
  appendAudit(db, actor.username, 'INVITE_USER', `Undangan dibuat untuk ${username} sebagai ${role}`, ip);
  markDirty();
  return ok({ ok: true, token, path: `/undangan/${token}` });
}

/**
 * Undangan yang masih bisa dipakai, atau hasil gagal. Hanya token yang benar-benar dibuat owner;
 * nama bawaan JavaScript seperti __proto__ bukan undangan.
 */
function usableInvite(token, notFoundMessage) {
  const inv = Object.hasOwn(db.invites, token) ? db.invites[token] : null;
  if (!inv) return { error: fail(404, notFoundMessage) };
  if (Date.now() - inv.createdAt > INVITE_VALID_MS) {
    return { error: fail(410, 'Tautan undangan telah kedaluwarsa (masa berlaku 48 jam).') };
  }
  if (inv.used) return { error: fail(409, 'Tautan undangan ini sudah pernah digunakan.') };
  return { inv };
}

export function getInvite(token) {
  const { inv, error } = usableInvite(token, 'Tautan undangan tidak ditemukan atau sudah tidak berlaku.');
  if (error) return error;
  return ok({ name: inv.name, username: inv.username, role: inv.role, createdAt: inv.createdAt });
}

export function acceptInvite(token, { password } = {}, ip) {
  const { inv, error } = usableInvite(token, 'Tautan undangan tidak ditemukan.');
  if (error) return error;
  const pass = String(password || '');
  if (!isValidPasswordLength(pass)) {
    return fail(400, `Sandi harus memiliki panjang ${MIN_PASSWORD_LEN}–${MAX_PASSWORD_LEN} karakter.`);
  }
  if (db.users.some((u) => u.username === inv.username)) {
    return fail(409, 'Username sudah dipakai. Minta owner membuat undangan baru.');
  }

  const newUser = {
    id: `u-${Date.now()}`,
    name: inv.name,
    username: inv.username,
    role: inv.role,
    isActive: true,
    createdAt: new Date().toISOString(),
    passwordHash: hashPassword(pass),
  };
  db.users.push(newUser);
  inv.used = true;
  inv.usedAt = new Date().toISOString();
  appendAudit(db, inv.username, 'INVITE_ACCEPTED', `Akun dibuat via undangan dengan peran ${inv.role}`, ip);
  markDirty();
  return ok({ ok: true, user: sanitizeUser(newUser) });
}

export function toggleActive(id, actor, ip) {
  const target = findUser(id);
  if (!target) return fail(404, 'Pengguna tidak ditemukan');
  if (target.role === ROLE.OWNER && target.isActive && activeOwnerCount() <= 1) {
    return fail(400, 'Owner terakhir tidak bisa dinonaktifkan');
  }
  target.isActive = !target.isActive;
  if (!target.isActive) endSessions(target);
  appendAudit(db, actor.username, target.isActive ? 'ENABLE_USER' : 'DISABLE_USER', `Status ${target.username} diubah`, ip);
  markDirty();
  return userList();
}

/** Menghapus akun secara permanen. Owner tidak bisa menghapus dirinya sendiri, jadi selalu tersisa satu owner. */
export function deleteUser(id, actor, ip) {
  const index = db.users.findIndex((u) => u.id === id);
  if (index === -1) return fail(404, 'Pengguna tidak ditemukan');
  const target = db.users[index];
  if (target.id === actor.id) return fail(400, 'Akun yang sedang dipakai tidak bisa dihapus');
  endSessions(target);
  db.users.splice(index, 1);
  appendAudit(db, actor.username, 'DELETE_USER', `Akun ${target.username} (${target.role}) dihapus`, ip);
  markDirty();
  return userList();
}

/** Pegawai lupa sandi: owner membuatkan sandi sementara, hanya tampil sekali. */
export function createTempPassword(id, actor, ip) {
  const target = findUser(id);
  if (!target) return fail(404, 'Pengguna tidak ditemukan');
  if (target.role === ROLE.OWNER) {
    return fail(403, 'Sandi owner hanya bisa diganti dari akunnya sendiri atau dari laptop server');
  }
  const password = generateTempPassword();
  setPassword(target, password);
  appendAudit(db, actor.username, 'PASSWORD_RESET', `Sandi sementara dibuat untuk ${target.username}`, ip);
  return ok({ password });
}

export function changeRole(id, role, actor, ip) {
  const target = findUser(id);
  if (!target) return fail(404, 'Pengguna tidak ditemukan');
  if (!ROLES.includes(role)) return fail(400, 'Peran tidak valid');
  if (target.role === ROLE.OWNER && role !== ROLE.OWNER && activeOwnerCount() <= 1) {
    return fail(400, 'Owner terakhir tidak bisa diturunkan perannya');
  }
  target.role = role;
  appendAudit(db, actor.username, 'CHANGE_ROLE', `Peran ${target.username} diubah ke ${role}`, ip);
  markDirty();
  return userList();
}
