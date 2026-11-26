import type { Role, BlowerMode } from './schemas';

export interface User {
  id: string;
  name: string;
  email: string;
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
  status: 'online' | 'offline';
  lastSeen: string;
  firmwareVersion: string;
}

export interface ServerSettings {
  version: number;
  upperThreshold: number;
  lowerThreshold: number;
  updatedBy: string;
  updatedAt: string;
}

const DEFAULT_USERS: User[] = [
  {
    id: 'u-1',
    name: 'Astuti (Owner)',
    email: 'owner@anggrekastuti.id',
    role: 'owner',
    isActive: true,
    createdAt: '2026-01-01T08:00:00Z',
  },
  {
    id: 'u-2',
    name: 'Budi (Operator)',
    email: 'budi@anggrekastuti.id',
    role: 'operator',
    isActive: true,
    createdAt: '2026-02-15T09:30:00Z',
  },
  {
    id: 'u-3',
    name: 'Siti (Pengamat)',
    email: 'siti@anggrekastuti.id',
    role: 'pengamat',
    isActive: true,
    createdAt: '2026-03-10T14:20:00Z',
  },
];

const STORAGE_SESSION = 'aa_session';
const STORAGE_FAILED_LOGIN = 'aa_failed_logins';
const STORAGE_SETTINGS = 'aa_server_settings';
const STORAGE_USERS = 'aa_users';
const STORAGE_AUDIT = 'aa_audit_log';

export const api = {
  // Auth
  async login(email: string, pass: string, keepLoggedIn = true): Promise<Session> {
    const failedData = JSON.parse(localStorage.getItem(STORAGE_FAILED_LOGIN) || '{"count":0,"lockUntil":0}');
    const now = Date.now();

    if (failedData.lockUntil && failedData.lockUntil > now) {
      const waitMin = Math.ceil((failedData.lockUntil - now) / 60000);
      throw new Error(`Terlalu banyak percobaan. Coba lagi dalam ${waitMin} menit.`);
    }

    // Generic verification (simulated server backend)
    const users: User[] = JSON.parse(localStorage.getItem(STORAGE_USERS) || JSON.stringify(DEFAULT_USERS));
    const normalized = email.toLowerCase().trim();
    const user = users.find((u) => u.email === normalized && u.isActive);

    // Password minimal 10 karakter
    if (!user || pass.length < 10) {
      const newCount = (failedData.count || 0) + 1;
      let lockUntil = 0;
      if (newCount >= 5) {
        lockUntil = now + 15 * 60 * 1000; // 15 menit
      }
      localStorage.setItem(STORAGE_FAILED_LOGIN, JSON.stringify({ count: newCount, lockUntil }));
      throw new Error('Email atau sandi salah');
    }

    // Reset failed counter
    localStorage.removeItem(STORAGE_FAILED_LOGIN);

    const days = keepLoggedIn ? 30 : 1;
    const session: Session = {
      token: 'sess_' + Math.random().toString(36).substring(2),
      user,
      expiresAt: new Date(now + days * 24 * 60 * 60 * 1000).toISOString(),
    };

    localStorage.setItem(STORAGE_SESSION, JSON.stringify(session));
    this.addAudit(user.email, 'LOGIN', 'Berhasil login dari web PWA');
    return session;
  },

  getCurrentSession(): Session | null {
    const raw = localStorage.getItem(STORAGE_SESSION);
    if (!raw) return null;
    try {
      const sess: Session = JSON.parse(raw);
      if (new Date(sess.expiresAt).getTime() < Date.now()) {
        localStorage.removeItem(STORAGE_SESSION);
        return null;
      }
      return sess;
    } catch {
      localStorage.removeItem(STORAGE_SESSION);
      return null;
    }
  },

  logout(): void {
    const sess = this.getCurrentSession();
    if (sess) {
      this.addAudit(sess.user.email, 'LOGOUT', 'Keluar dari sesi');
    }
    localStorage.removeItem(STORAGE_SESSION);
  },

  // Settings with Versioning & Conflict Detection
  getSettings(): ServerSettings {
    const raw = localStorage.getItem(STORAGE_SETTINGS);
    if (raw) {
      return JSON.parse(raw);
    }
    const def: ServerSettings = {
      version: 1,
      upperThreshold: 30,
      lowerThreshold: 25,
      updatedBy: 'Sistem',
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(def));
    return def;
  },

  saveSettings(expectedVersion: number, upper: number, lower: number, userEmail: string): ServerSettings {
    const current = this.getSettings();
    if (current.version !== expectedVersion) {
      throw new Error(`Konflik pengaturan: Terakhir diubah oleh ${current.updatedBy} pada ${new Date(current.updatedAt).toLocaleTimeString('id-ID')}. Nilai dimuat ulang.`);
    }

    const updated: ServerSettings = {
      version: current.version + 1,
      upperThreshold: upper,
      lowerThreshold: lower,
      updatedBy: userEmail,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(updated));
    this.addAudit(userEmail, 'UPDATE_SETTINGS', `Ambang diubah: Nyala ${upper}°C, Mati ${lower}°C (v${updated.version})`);
    return updated;
  },

  // Users management
  getUsers(): User[] {
    const raw = localStorage.getItem(STORAGE_USERS);
    if (raw) return JSON.parse(raw);
    localStorage.setItem(STORAGE_USERS, JSON.stringify(DEFAULT_USERS));
    return DEFAULT_USERS;
  },

  inviteUser(name: string, email: string, role: Role, byUser: string): string {
    const users = this.getUsers();
    if (users.some((u) => u.email === email.toLowerCase())) {
      throw new Error('Email sudah terdaftar');
    }
    const token = 'inv_' + Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);
    const inviteData = { token, name, email: email.toLowerCase(), role, createdAt: Date.now(), used: false };
    localStorage.setItem('invite_' + token, JSON.stringify(inviteData));
    this.addAudit(byUser, 'INVITE_USER', `Undangan dibuat untuk ${email} sebagai ${role}`);
    return `${window.location.origin}/undangan/${token}`;
  },

  toggleUserActive(userId: string, byUser: string): User[] {
    const users = this.getUsers();
    const target = users.find((u) => u.id === userId);
    if (!target) throw new Error('Pengguna tidak ditemukan');

    // Owner terakhir tidak boleh dinonaktifkan
    const activeOwners = users.filter((u) => u.role === 'owner' && u.isActive);
    if (target.role === 'owner' && target.isActive && activeOwners.length <= 1) {
      throw new Error('Owner terakhir tidak bisa dinonaktifkan');
    }

    target.isActive = !target.isActive;
    localStorage.setItem(STORAGE_USERS, JSON.stringify(users));
    this.addAudit(byUser, target.isActive ? 'ENABLE_USER' : 'DISABLE_USER', `Status ${target.email} diubah`);
    return users;
  },

  changeUserRole(userId: string, newRole: Role, byUser: string): User[] {
    const users = this.getUsers();
    const target = users.find((u) => u.id === userId);
    if (!target) throw new Error('Pengguna tidak ditemukan');

    if (target.role === 'owner' && newRole !== 'owner') {
      const activeOwners = users.filter((u) => u.role === 'owner');
      if (activeOwners.length <= 1) {
        throw new Error('Owner terakhir tidak bisa diturunkan perannya');
      }
    }

    target.role = newRole;
    localStorage.setItem(STORAGE_USERS, JSON.stringify(users));
    this.addAudit(byUser, 'CHANGE_ROLE', `Peran ${target.email} diubah ke ${newRole}`);
    return users;
  },

  // Audit Log
  getAuditLog(): AuditEntry[] {
    const raw = localStorage.getItem(STORAGE_AUDIT);
    if (raw) return JSON.parse(raw);
    return [
      {
        id: 'aud-1',
        timestamp: new Date(Date.now() - 3600000).toISOString(),
        userEmail: 'owner@anggrekastuti.id',
        action: 'SYSTEM_START',
        details: 'Sistem ESP32 & Web Monitor diinisialisasi',
        ip: '192.168.1.10',
      },
    ];
  },

  addAudit(userEmail: string, action: string, details: string) {
    const logs = this.getAuditLog();
    const entry: AuditEntry = {
      id: 'aud-' + Date.now(),
      timestamp: new Date().toISOString(),
      userEmail,
      action,
      details,
      ip: '127.0.0.1 (Klien)',
    };
    logs.unshift(entry);
    if (logs.length > 100) logs.pop();
    localStorage.setItem(STORAGE_AUDIT, JSON.stringify(logs));
  },

  // Blower Command with ACK & TTL
  async sendBlowerCommand(cmd: { mode: BlowerMode; fan?: boolean; userEmail: string; espOnline: boolean }): Promise<{ success: boolean; message: string }> {
    if (!cmd.espOnline) {
      throw new Error('Alat utama (ESP32) terputus. Perintah tidak dapat dikirim.');
    }
    // Simulate network roundtrip and ACK
    await new Promise((res) => setTimeout(res, 250));
    this.addAudit(cmd.userEmail, 'BLOWER_COMMAND', `Mode: ${cmd.mode}, Fan: ${cmd.fan !== undefined ? (cmd.fan ? 'ON' : 'OFF') : 'Auto'}`);
    return { success: true, message: 'Perintah terkirim dan di-ACK oleh ESP32' };
  },
};
