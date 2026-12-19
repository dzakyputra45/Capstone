import type { Role, BlowerMode } from './schemas';
import { apiUrl, appUrl } from './config';

export interface User {
  id: string;
  name: string;
  username: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
  photo?: string;
}

export interface Session {
  token: string;
  user: User;
  expiresAt: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  userEmail: string;
  action: string;
  details: string;
  ip: string;
}

export interface AuditPage {
  logs: AuditEntry[];
  page: number;
  total: number;
  hasMore: boolean;
}

const AUDIT_PAGE_SIZE = 50;

export interface ServerSettings {
  version: number;
  upperThreshold: number;
  lowerThreshold: number;
  updatedBy: string;
  updatedAt: string;
}

export interface InviteInfo {
  name: string;
  username: string;
  role: Role;
  createdAt: number;
}

const STORAGE_SESSION = 'aa_session';

export const MIN_PASSWORD_LEN = 10;
export const MAX_PASSWORD_LEN = 32;

function notifySessionChange() {
  window.dispatchEvent(new Event('aa-session-change'));
}

export function getAuthToken(): string {
  try {
    const raw = localStorage.getItem(STORAGE_SESSION);
    if (!raw) return '';
    const parsed: Session = JSON.parse(raw);
    return parsed?.token || '';
  } catch {
    return '';
  }
}

/** Memanggil API tanpa login. `path` relatif terhadap alamat API, contoh: '/state'. */
export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(apiUrl(path), init);
}

/** Memanggil API dengan token sesi. Sesi dihapus bila server menjawab 401. */
export async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getAuthToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await apiFetch(path, { ...init, headers });
  if (res.status === 401) {
    localStorage.removeItem(STORAGE_SESSION);
    notifySessionChange();
  }
  return res;
}

async function parseJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    // Non-JSON response
  }
  if (!res.ok) {
    throw new Error(data?.error || fallbackMsg);
  }
  return data as T;
}

export const api = {
  // Auth
  async login(username: string, pass: string, keepLoggedIn = true): Promise<Session> {
    const res = await apiFetch('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password: pass, keepLoggedIn }),
    });
    const session = await parseJsonOrThrow<Session>(res, 'Username atau sandi salah');
    localStorage.setItem(STORAGE_SESSION, JSON.stringify(session));
    notifySessionChange();
    return session;
  },

  getCurrentSession(): Session | null {
    const raw = localStorage.getItem(STORAGE_SESSION);
    if (!raw) return null;
    try {
      const sess: Session = JSON.parse(raw);
      if (!sess?.token || !sess?.user || new Date(sess.expiresAt).getTime() < Date.now()) {
        localStorage.removeItem(STORAGE_SESSION);
        return null;
      }
      return sess;
    } catch {
      localStorage.removeItem(STORAGE_SESSION);
      return null;
    }
  },

  async refreshSession(): Promise<Session | null> {
    const current = this.getCurrentSession();
    if (!current) return null;
    try {
      const res = await authFetch('/auth/me', { cache: 'no-store' });
      if (!res.ok) return null;
      const fresh = await res.json();
      const updated: Session = {
        token: fresh.token || current.token,
        user: fresh.user,
        expiresAt: fresh.expiresAt || current.expiresAt,
      };
      localStorage.setItem(STORAGE_SESSION, JSON.stringify(updated));
      notifySessionChange();
      return updated;
    } catch {
      return current;
    }
  },

  logout(): void {
    const token = getAuthToken();
    localStorage.removeItem(STORAGE_SESSION);
    notifySessionChange();
    if (token) {
      apiFetch('/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  },

  /** `null` menghapus foto. */
  async changePhoto(photo: string | null): Promise<void> {
    const res = await authFetch('/auth/photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photo }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Gagal menyimpan foto');
    }
    await this.refreshSession();
  },

  async changeUsername(username: string, password: string): Promise<void> {
    const res = await authFetch('/auth/change-username', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Gagal mengganti username');
    }
    // Memperbarui nama yang tersimpan di browser
    await this.refreshSession();
  },

  async changePassword(currentPass: string, newPass: string): Promise<void> {
    const res = await authFetch('/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPass, newPass }),
    });
    await parseJsonOrThrow(res, 'Gagal mengubah sandi');
  },

  /** Di laptop server sandi bisa diganti langsung; dari tempat lain perlu kunci reset (RESET_KEY). */
  async getResetAccess(): Promise<{ allowed: boolean; needsKey: boolean }> {
    const res = await apiFetch('/auth/reset-password', { cache: 'no-store' });
    return parseJsonOrThrow(res, 'Gagal menghubungi server');
  },

  async resetPassword(username: string, newPass: string, resetKey?: string): Promise<void> {
    const res = await apiFetch('/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, newPass, resetKey }),
    });
    await parseJsonOrThrow(res, 'Gagal mengubah sandi');
  },

  async revokeOtherSessions(): Promise<{ revokedCount: number }> {
    const res = await authFetch('/auth/revoke-others', { method: 'POST' });
    return parseJsonOrThrow(res, 'Gagal mencabut sesi perangkat lain');
  },

  // Settings
  async getSettings(): Promise<ServerSettings> {
    const res = await authFetch('/settings', { cache: 'no-store' });
    return parseJsonOrThrow<ServerSettings>(res, 'Gagal memuat pengaturan');
  },

  // Users & Invites
  async getUsers(): Promise<User[]> {
    const res = await authFetch('/users', { cache: 'no-store' });
    const data = await parseJsonOrThrow<{ users: User[] }>(res, 'Gagal memuat daftar pengguna');
    return data.users;
  },

  async inviteUser(name: string, username: string, role: Role): Promise<string> {
    const res = await authFetch('/users/invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, username, role }),
    });
    const data = await parseJsonOrThrow<{ path: string }>(res, 'Gagal membuat undangan');
    return appUrl(data.path);
  },

  async getInviteInfo(token: string): Promise<InviteInfo> {
    const res = await apiFetch(`/invites/${encodeURIComponent(token)}`, { cache: 'no-store' });
    return parseJsonOrThrow<InviteInfo>(res, 'Tautan undangan tidak valid');
  },

  async acceptInvite(token: string, password: string): Promise<User> {
    const res = await apiFetch(`/invites/${encodeURIComponent(token)}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await parseJsonOrThrow<{ user: User }>(res, 'Gagal mengaktifkan akun');
    return data.user;
  },

  async createTempPassword(userId: string): Promise<string> {
    const res = await authFetch(`/users/${encodeURIComponent(userId)}/reset-password`, { method: 'POST' });
    const data = await parseJsonOrThrow<{ password: string }>(res, 'Gagal membuat sandi sementara');
    return data.password;
  },

  async toggleUserActive(userId: string): Promise<User[]> {
    const res = await authFetch(`/users/${encodeURIComponent(userId)}/toggle`, { method: 'PATCH' });
    const data = await parseJsonOrThrow<{ users: User[] }>(res, 'Gagal mengubah status pengguna');
    return data.users;
  },

  async changeUserRole(userId: string, newRole: Role): Promise<User[]> {
    const res = await authFetch(`/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: newRole }),
    });
    const data = await parseJsonOrThrow<{ users: User[] }>(res, 'Gagal mengubah peran pengguna');
    return data.users;
  },

  // Audit Log
  async deleteUser(userId: string): Promise<User[]> {
    const res = await authFetch(`/users/${encodeURIComponent(userId)}`, { method: 'DELETE' });
    const data = await parseJsonOrThrow<{ users: User[] }>(res, 'Gagal menghapus pengguna');
    return data.users;
  },

  /** Satu halaman log, terbaru lebih dulu. */
  async getAuditLog(page = 1): Promise<AuditPage> {
    const res = await authFetch(`/audit?page=${page}&limit=${AUDIT_PAGE_SIZE}`, { cache: 'no-store' });
    return parseJsonOrThrow<AuditPage>(res, 'Gagal memuat log audit');
  },

  // Blower & Settings Commands
  async sendCommand(payload: {
    action: 'set_mode' | 'toggle_fan' | 'save_settings' | 'start_timer' | 'stop_timer' | 'set_timer_config';
    mode?: BlowerMode;
    upper?: number;
    lower?: number;
    expectedVersion?: number;
    timerType?: 'once' | 'cycle';
    timerOnHours?: number;
    timerOffHours?: number;
    timerSafety?: boolean;
    timerSpeedMultiplier?: number;
  }): Promise<any> {
    const res = await authFetch('/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res, 'Gagal mengirim perintah ke server');
  },
};
