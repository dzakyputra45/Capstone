// Menyalakan server sungguhan dengan data sementara untuk tes. Telegram selalu kosong,
// supaya tes tidak pernah memakai bot yang asli.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { coreOf, hashPassword, hydrateDb } from './repositories/store.js';

const SERVER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'index.js');
export const TEST_PASSWORD = 'SandiUjiKeamanan1';

/** Akun: owner (bawaan) ditambah pegawai dengan nama-nama di `staff`. Semua memakai TEST_PASSWORD. */
export async function startTestServer({ staff = ['budi', 'siti'] } = {}) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aa-uji-')), 'db.json');
  const port = 3900 + Math.floor(Math.random() * 90);
  const db = coreOf(hydrateDb(null));
  for (const name of staff) db.users.push({ ...db.users[0], id: `u-${name}`, name, username: name, role: 'pegawai' });
  for (const user of db.users) user.passwordHash = hashPassword(TEST_PASSWORD);
  db.telegram = { botToken: '', recipients: [], enabled: false, preferences: {} };
  fs.writeFileSync(file, JSON.stringify(db));

  const env = { ...process.env, DATA_FILE: file, PORT: String(port) };
  for (const key of Object.keys(env)) if (/^(KV_|UPSTASH_|TELEGRAM_|VERCEL|RESET_KEY|CRON_SECRET|BASE_PATH)/.test(key)) delete env[key];
  const child = spawn(process.execPath, [SERVER], { env, stdio: 'ignore' });

  async function call(method, url, body, token, headers = {}) {
    const res = await fetch(`http://localhost:${port}${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...headers },
      body: body && (typeof body === 'string' ? body : JSON.stringify(body)),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* bukan JSON */ }
    return { status: res.status, json, text, headers: res.headers };
  }

  for (let i = 0; i < 60; i++) {
    try {
      await call('GET', '/api/state');
      return {
        call,
        login: async (username, password = TEST_PASSWORD) => (await call('POST', '/api/auth/login', { username, password })).json?.token,
        saved: () => JSON.parse(fs.readFileSync(file, 'utf-8')),
        stop: () => child.kill(),
      };
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  child.kill();
  throw new Error('server uji tidak menyala');
}
