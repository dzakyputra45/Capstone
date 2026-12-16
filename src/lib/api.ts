import type { Role, BlowerMode } from './schemas';

export interface User {
  id: string;
  name: string;
  username: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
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

export interface DeviceInfo {
  id: string;
  name: string;
  firmwareVersion: string;
  protocol: string;
  telemetryEndpoint: string;
  heartbeatEndpoint: string;
  deviceKey: string;
  requireDeviceKey: boolean;
  lastSeen: string | null;
  espOnline?: boolean;
  sensorOk?: boolean;
}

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

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const token = getAuthToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(input, { ...init, headers });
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
    const res = await fetch('/api/auth/login', {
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
      const res = await authFetch('/api/auth/me', { cache: 'no-store' });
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
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  },

  async changeUsername(username: string, password: string): Promise<void> {
    const res = await authFetch('/api/auth/change-username', {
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
    const res = await authFetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPass, newPass }),
    });
    await parseJsonOrThrow(res, 'Gagal mengubah sandi');
  },

  /** Di laptop server sandi bisa diganti langsung; dari tempat lain perlu kunci reset (RESET_KEY). */
  async getResetAccess(): Promise<{ allowed: boolean; needsKey: boolean }> {
    const res = await fetch('/api/auth/reset-password', { cache: 'no-store' });
    return parseJsonOrThrow(res, 'Gagal menghubungi server');
  },

  async resetPassword(username: string, newPass: string, resetKey?: string): Promise<void> {
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, newPass, resetKey }),
    });
    await parseJsonOrThrow(res, 'Gagal mengubah sandi');
  },

  async revokeOtherSessions(): Promise<{ revokedCount: number }> {
    const res = await authFetch('/api/auth/revoke-others', { method: 'POST' });
    return parseJsonOrThrow(res, 'Gagal mencabut sesi perangkat lain');
  },

  // Settings
  async getSettings(): Promise<ServerSettings> {
    const res = await authFetch('/api/settings', { cache: 'no-store' });
    return parseJsonOrThrow<ServerSettings>(res, 'Gagal memuat pengaturan');
  },

  // Users & Invites
  async getUsers(): Promise<User[]> {
    const res = await authFetch('/api/users', { cache: 'no-store' });
    const data = await parseJsonOrThrow<{ users: User[] }>(res, 'Gagal memuat daftar pengguna');
    return data.users;
  },

  async inviteUser(name: string, username: string, role: Role): Promise<string> {
    const res = await authFetch('/api/users/invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, username, role }),
    });
    const data = await parseJsonOrThrow<{ path: string }>(res, 'Gagal membuat undangan');
    return `${window.location.origin}${data.path}`;
  },

  async getInviteInfo(token: string): Promise<InviteInfo> {
    const res = await fetch(`/api/invites/${encodeURIComponent(token)}`, { cache: 'no-store' });
    return parseJsonOrThrow<InviteInfo>(res, 'Tautan undangan tidak valid');
  },

  async acceptInvite(token: string, password: string): Promise<User> {
    const res = await fetch(`/api/invites/${encodeURIComponent(token)}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await parseJsonOrThrow<{ user: User }>(res, 'Gagal mengaktifkan akun');
    return data.user;
  },

  async createTempPassword(userId: string): Promise<string> {
    const res = await authFetch(`/api/users/${encodeURIComponent(userId)}/reset-password`, { method: 'POST' });
    const data = await parseJsonOrThrow<{ password: string }>(res, 'Gagal membuat sandi sementara');
    return data.password;
  },

  async toggleUserActive(userId: string): Promise<User[]> {
    const res = await authFetch(`/api/users/${encodeURIComponent(userId)}/toggle`, { method: 'PATCH' });
    const data = await parseJsonOrThrow<{ users: User[] }>(res, 'Gagal mengubah status pengguna');
    return data.users;
  },

  async changeUserRole(userId: string, newRole: Role): Promise<User[]> {
    const res = await authFetch(`/api/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: newRole }),
    });
    const data = await parseJsonOrThrow<{ users: User[] }>(res, 'Gagal mengubah peran pengguna');
    return data.users;
  },

  // Audit Log
  async getAuditLog(): Promise<AuditEntry[]> {
    const res = await authFetch('/api/audit', { cache: 'no-store' });
    const data = await parseJsonOrThrow<{ logs: AuditEntry[] }>(res, 'Gagal memuat log audit');
    return data.logs;
  },

  // Devices
  async getDeviceInfo(): Promise<DeviceInfo> {
    const res = await authFetch('/api/devices', { cache: 'no-store' });
    const data = await parseJsonOrThrow<{ device: DeviceInfo }>(res, 'Gagal memuat info perangkat');
    return data.device;
  },

  async rotateDeviceKey(): Promise<string> {
    const res = await authFetch('/api/devices/rotate-key', { method: 'POST' });
    const data = await parseJsonOrThrow<{ deviceKey: string }>(res, 'Gagal memutar kunci perangkat');
    return data.deviceKey;
  },

  async setRequireDeviceKey(requireDeviceKey: boolean): Promise<boolean> {
    const res = await authFetch('/api/devices/security', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requireDeviceKey }),
    });
    const data = await parseJsonOrThrow<{ requireDeviceKey: boolean }>(res, 'Gagal memperbarui keamanan perangkat');
    return data.requireDeviceKey;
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
    const res = await authFetch('/api/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res, 'Gagal mengirim perintah ke server');
  },
};
